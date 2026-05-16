"""Voice endpoint — record audio → Whisper transcribe → RAG chat → answer.

Two surfaces with shared internals:

  - POST /voice       : multipart audio + project_id → SSE answer stream
  - POST /voice/text  : form question + project_id → SSE answer stream (mic-less testing)

Both go through the same RAG context gather (master doc, summaries, top-matching
transcript segments — keyword + optional vector), persist conversation/messages,
and stream answers in the same {type, text} event shape.
"""

import asyncio
import json
import math
import os
import tempfile
import time
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from groq import Groq
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession
from sse_starlette.sse import EventSourceResponse

from app.ai import get_ai_provider
from app.config import get_settings
from app.db.engine import get_session
from app.db.models import (
    Conversation,
    FileDoc,
    Meeting,
    Message,
    TranscriptSegment,
)
from app.ids import conversation_id, message_id

router = APIRouter(tags=["voice"])

WHISPER_MODEL = "whisper-large-v3-turbo"
MAX_AUDIO_BYTES = 25 * 1024 * 1024  # Groq's documented per-request limit
MAX_SEGMENT_HITS = 8

# mime token → file extension we'll hand the SDK
_EXT_BY_MIME_TOKEN = {
    "webm": "webm",
    "wav": "wav",
    "mp3": "mp3",
    "mpeg": "mp3",
    "ogg": "ogg",
    "m4a": "m4a",
    "mp4": "m4a",
    "flac": "flac",
}


def _cosine(a: list[float], b: list[float]) -> float:
    if len(a) != len(b) or not a:
        return 0.0
    dot = sum(x * y for x, y in zip(a, b, strict=False))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(x * x for x in b))
    return dot / (na * nb) if na * nb > 0 else 0.0


def _ext_from_mime(mime: str) -> str:
    """Map an upload's content_type to a sane file extension. Defaults to webm."""
    lowered = mime.lower()
    for token, ext in _EXT_BY_MIME_TOKEN.items():
        if token in lowered:
            return ext
    return "webm"


async def _transcribe_audio(audio: bytes, mime: str) -> str:
    """Run Groq Whisper on the audio bytes; returns the transcript text.

    The Groq SDK is synchronous, so we offload to a worker thread to keep the
    FastAPI event loop free during the (1-10s) transcription call.
    """
    if not audio:
        return ""
    settings = get_settings()
    if not settings.groq_api_key:
        raise HTTPException(status_code=503, detail="GROQ_API_KEY not configured")

    ext = _ext_from_mime(mime)

    def _run() -> str:
        client = Groq(api_key=settings.groq_api_key)
        with tempfile.NamedTemporaryFile(suffix=f".{ext}", delete=False) as f:
            f.write(audio)
            tmp = f.name
        try:
            with open(tmp, "rb") as fh:
                resp = client.audio.transcriptions.create(
                    file=(f"audio.{ext}", fh),
                    model=WHISPER_MODEL,
                    response_format="text",
                )
            return str(resp).strip()
        finally:
            os.unlink(tmp)

    return await asyncio.to_thread(_run)


async def _build_rag_context(
    session: AsyncSession,
    project_id: str,
    question: str,
) -> list[str]:
    """Gather context to anchor the model's answer.

    Order: master doc → most recent summaries → top transcript segments
    (keyword + vector hits). All scoped to the given project.
    """
    provider = get_ai_provider()
    parts: list[str] = []

    master = (
        await session.exec(
            select(FileDoc)
            .where(FileDoc.project_id == project_id, FileDoc.kind == "master")
            .order_by(FileDoc.version.desc())  # type: ignore[union-attr]
            .limit(1)
        )
    ).first()
    if master:
        parts.append(f"[Master Document]\n{master.content}")

    summaries = (
        await session.exec(
            select(FileDoc).where(
                FileDoc.project_id == project_id, FileDoc.kind == "summary"
            )
        )
    ).all()
    for s in summaries[:3]:
        parts.append(f"[Summary: {s.title}]\n{s.content}")

    meetings = (
        await session.exec(select(Meeting).where(Meeting.project_id == project_id))
    ).all()
    meeting_ids = [m.id for m in meetings]
    if not meeting_ids:
        return parts

    all_segs = (
        await session.exec(
            select(TranscriptSegment).where(
                TranscriptSegment.meeting_id.in_(meeting_ids)  # type: ignore[attr-defined]
            )
        )
    ).all()

    ql = question.lower()
    words = [w for w in ql.split() if w]
    matched: list[TranscriptSegment] = [
        s for s in all_segs if any(w in s.text.lower() for w in words)
    ]

    embedded = [s for s in all_segs if s.embedding]
    if embedded:
        try:
            [query_vec] = await provider.embed([question])
            scored: list[tuple[TranscriptSegment, float]] = []
            for seg in embedded:
                seg_vec = json.loads(seg.embedding) if seg.embedding else []
                scored.append((seg, _cosine(query_vec, seg_vec)))
            scored.sort(key=lambda x: x[1], reverse=True)
            for seg, _ in scored[:5]:
                if seg not in matched:
                    matched.append(seg)
        except Exception as exc:
            # Vector match is best-effort — fall back to keyword hits if anything goes wrong.
            print(f"[VOICE] vector match skipped: {exc}")

    for seg in matched[:MAX_SEGMENT_HITS]:
        mt = next((m for m in meetings if m.id == seg.meeting_id), None)
        mtitle = mt.title if mt else "Unknown"
        mins, secs = divmod(seg.start_ms // 1000, 60)
        parts.append(
            f"[seg:{seg.id} | meeting:{mtitle} | {mins:02d}:{secs:02d} | {seg.speaker}]\n{seg.text}"
        )

    return parts


async def _get_or_create_conversation(session: AsyncSession, project_id: str) -> str:
    existing = (
        await session.exec(
            select(Conversation).where(Conversation.project_id == project_id).limit(1)
        )
    ).first()
    if existing:
        return existing.id
    cid = conversation_id()
    session.add(Conversation(id=cid, project_id=project_id))
    await session.commit()
    return cid


async def _save_user_message(
    session: AsyncSession,
    conv_id: str,
    label: str,
    text: str,
) -> str:
    mid = message_id()
    session.add(
        Message(
            id=mid,
            conversation_id=conv_id,
            role="user",
            content=f"[{label}] {text}",
        )
    )
    await session.commit()
    return mid


def _persist_voice_audio(conv_id: str, msg_id: str, audio: bytes, mime: str) -> Path | None:
    """Write uploaded audio under {storage_path}/voice/{conv_id}/{msg_id}.{ext}.

    Best-effort: persistence failures are logged and swallowed so the user still
    gets their answer. Returns the path written, or None on failure.
    """
    ext = _ext_from_mime(mime)
    target = Path(get_settings().storage_path) / "voice" / conv_id / f"{msg_id}.{ext}"
    try:
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(audio)
        return target
    except OSError as exc:
        print(f"[VOICE] failed to persist audio at {target}: {exc}")
        return None


async def _stream_answer(
    *,
    provider: Any,
    question: str,
    context_parts: list[str],
    conv_id: str,
    session: AsyncSession,
    started_at: float,
) -> AsyncIterator[dict[str, str]]:
    """SSE generator: transcription event → streamed answer chunks → done. Persists assistant message."""
    full = ""
    yield {"data": json.dumps({"type": "transcription", "text": question})}

    t_stream = time.time()
    async for chunk in provider.chat_stream(
        [{"role": "user", "content": question}],
        context_parts,
    ):
        full += chunk
        yield {"data": json.dumps({"type": "answer", "text": chunk})}

    yield {"data": json.dumps({"type": "done"})}

    session.add(
        Message(
            id=message_id(),
            conversation_id=conv_id,
            role="assistant",
            content=full,
        )
    )
    await session.commit()

    stream_ms = int((time.time() - t_stream) * 1000)
    total_ms = int((time.time() - started_at) * 1000)
    print(f"   [OK] Answer: {len(full)} chars in {stream_ms}ms (total: {total_ms}ms)")


@router.post("/voice")
async def voice_chat(
    audio: UploadFile = File(...),
    project_id: str = Form(...),
    session: AsyncSession = Depends(get_session),
):
    """Mic audio → Whisper → RAG context → streamed Llama answer."""
    t0 = time.time()
    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="empty audio upload")
    if len(audio_bytes) > MAX_AUDIO_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"audio exceeds {MAX_AUDIO_BYTES // (1024 * 1024)} MB limit",
        )

    mime = audio.content_type or "audio/webm"
    print(f"\n[VOICE] Received {len(audio_bytes)} bytes ({mime}) for project {project_id[:16]}…")

    t1 = time.time()
    print("   [STEP] Transcribing with Whisper…")
    question = await _transcribe_audio(audio_bytes, mime)
    print(f"   [OK] Transcribed in {int((time.time() - t1) * 1000)}ms: \"{question}\"")
    if not question:
        return {"error": "No speech detected", "transcription": ""}

    conv_id = await _get_or_create_conversation(session, project_id)
    msg_id = await _save_user_message(session, conv_id, "voice", question)

    saved = _persist_voice_audio(conv_id, msg_id, audio_bytes, mime)
    if saved:
        print(f"   [OK] Audio persisted to {saved}")

    print("   [STEP] Building RAG context…")
    context_parts = await _build_rag_context(session, project_id, question)
    print(f"   [OK] {len(context_parts)} context chunks")

    print("   [STEP] Streaming answer from Groq…")
    provider = get_ai_provider()
    return EventSourceResponse(
        _stream_answer(
            provider=provider,
            question=question,
            context_parts=context_parts,
            conv_id=conv_id,
            session=session,
            started_at=t0,
        )
    )


@router.post("/voice/text")
async def text_voice_chat(
    project_id: str = Form(...),
    question: str = Form(...),
    session: AsyncSession = Depends(get_session),
):
    """Same as /voice but text-in, for mic-less testing. Full feature parity."""
    t0 = time.time()
    question = question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="empty question")

    print(f'\n[VOICE/TEXT] project: {project_id[:16]}… | "{question[:60]}"')

    conv_id = await _get_or_create_conversation(session, project_id)
    await _save_user_message(session, conv_id, "text", question)

    context_parts = await _build_rag_context(session, project_id, question)
    print(f"   [OK] {len(context_parts)} context chunks")

    provider = get_ai_provider()
    return EventSourceResponse(
        _stream_answer(
            provider=provider,
            question=question,
            context_parts=context_parts,
            conv_id=conv_id,
            session=session,
            started_at=t0,
        )
    )
