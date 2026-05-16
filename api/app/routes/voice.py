"""Voice endpoint — record audio → Whisper transcribe → RAG chat → answer."""

import json
import math
import time
import tempfile
import os

from fastapi import APIRouter, Depends, UploadFile, File, Form
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession
from sse_starlette.sse import EventSourceResponse

from app.ai import get_ai_provider
from app.db.engine import get_session
from app.db.models import (
    FileDoc,
    Meeting,
    TranscriptSegment,
    Conversation,
    Message,
)
from app.ids import conversation_id, message_id

router = APIRouter(tags=["voice"])


def _cosine(a: list[float], b: list[float]) -> float:
    if len(a) != len(b) or not a:
        return 0.0
    dot = sum(x * y for x, y in zip(a, b, strict=False))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(x * x for x in b))
    return dot / (na * nb) if na * nb > 0 else 0.0


@router.post("/voice")
async def voice_chat(
    audio: UploadFile = File(...),
    project_id: str = Form(...),
    session: AsyncSession = Depends(get_session),
):
    """
    Full voice pipeline:
    1. Receive audio from mic
    2. Transcribe with Groq Whisper (free)
    3. Search project's meetings for relevant context
    4. Stream AI answer with citations
    """
    provider = get_ai_provider()
    t0 = time.time()

    # ── Step 1: Read audio ──
    audio_bytes = await audio.read()
    mime = audio.content_type or "audio/webm"
    print(f"\n[VOICE] Received {len(audio_bytes)} bytes ({mime}) for project {project_id[:16]}...")

    # ── Step 2: Transcribe with Whisper ──
    print("   [STEP] Transcribing with Whisper...")
    t1 = time.time()

    from groq import Groq
    from app.config import get_settings

    settings = get_settings()
    groq_client = Groq(api_key=settings.groq_api_key)

    # Save to temp file for Groq SDK
    ext = "webm" if "webm" in mime else "wav" if "wav" in mime else "mp3"
    with tempfile.NamedTemporaryFile(suffix=f".{ext}", delete=False) as f:
        f.write(audio_bytes)
        tmp_path = f.name

    try:
        with open(tmp_path, "rb") as audio_file:
            transcription = groq_client.audio.transcriptions.create(
                file=(f"audio.{ext}", audio_file),
                model="whisper-large-v3-turbo",
                response_format="text",
            )
        user_question = str(transcription).strip()
    finally:
        os.unlink(tmp_path)

    t_transcribe = int((time.time() - t1) * 1000)
    print(f"   [OK] Transcribed in {t_transcribe}ms: \"{user_question}\"")

    if not user_question:
        return {"error": "No speech detected", "transcription": ""}

    # ── Step 3: Search project context (segments + master doc) ──
    print("   [STEP] Searching project context...")

    # Get all meetings for this project
    meetings = (
        await session.exec(select(Meeting).where(Meeting.project_id == project_id))
    ).all()
    meeting_ids = [m.id for m in meetings]

    context_parts: list[str] = []

    # Get master doc
    master = (
        await session.exec(
            select(FileDoc)
            .where(FileDoc.project_id == project_id, FileDoc.kind == "master")
            .order_by(FileDoc.version.desc())
            .limit(1)
        )
    ).first()
    if master:
        context_parts.append(f"[Master Document]\n{master.content}")

    # Get summaries
    summaries = (
        await session.exec(
            select(FileDoc).where(
                FileDoc.project_id == project_id, FileDoc.kind == "summary"
            )
        )
    ).all()
    for s in summaries[:3]:
        context_parts.append(f"[Summary: {s.title}]\n{s.content}")

    # Search transcript segments by keyword
    if meeting_ids:
        all_segs = (
            await session.exec(
                select(TranscriptSegment).where(
                    TranscriptSegment.meeting_id.in_(meeting_ids)
                )
            )
        ).all()

        # Keyword match
        ql = user_question.lower()
        matched = [s for s in all_segs if any(w in s.text.lower() for w in ql.split())]

        # Vector match if embeddings exist
        embedded = [s for s in all_segs if s.embedding]
        if embedded:
            try:
                [query_vec] = await provider.embed([user_question])
                scored = []
                for seg in embedded:
                    seg_vec = json.loads(seg.embedding)
                    score = _cosine(query_vec, seg_vec)
                    scored.append((seg, score))
                scored.sort(key=lambda x: x[1], reverse=True)
                for seg, _ in scored[:5]:
                    if seg not in matched:
                        matched.append(seg)
            except Exception:
                pass

        # Add top matched segments as context
        for seg in matched[:8]:
            m = next((mt for mt in meetings if mt.id == seg.meeting_id), None)
            mtitle = m.title if m else "Unknown"
            mins = seg.start_ms // 60000
            secs = (seg.start_ms % 60000) // 1000
            context_parts.append(
                f"[seg:{seg.id} | meeting:{mtitle} | {mins:02d}:{secs:02d} | {seg.speaker}]\n{seg.text}"
            )

    print(f"   [OK] {len(context_parts)} context chunks found")

    # ── Step 4: Get or create conversation ──
    existing_conv = (
        await session.exec(
            select(Conversation)
            .where(Conversation.project_id == project_id)
            .limit(1)
        )
    ).first()
    conv_id = existing_conv.id if existing_conv else conversation_id()
    if not existing_conv:
        session.add(Conversation(id=conv_id, project_id=project_id))
        await session.commit()

    # Save user message
    session.add(
        Message(
            id=message_id(),
            conversation_id=conv_id,
            role="user",
            content=f"[voice] {user_question}",
        )
    )
    await session.commit()

    # ── Step 5: Stream AI answer ──
    print("   [STEP] Streaming answer from Groq...")
    start_stream = time.time()

    async def event_stream():
        full = ""
        # First send the transcription
        yield {"data": json.dumps({"type": "transcription", "text": user_question})}

        async for chunk in provider.chat_stream(
            [{"role": "user", "content": user_question}],
            context_parts,
        ):
            full += chunk
            yield {"data": json.dumps({"type": "answer", "text": chunk})}

        yield {"data": json.dumps({"type": "done"})}

        # Save assistant response
        session.add(
            Message(
                id=message_id(),
                conversation_id=conv_id,
                role="assistant",
                content=full,
            )
        )
        await session.commit()

        total_ms = int((time.time() - t0) * 1000)
        stream_ms = int((time.time() - start_stream) * 1000)
        print(f"   [OK] Answer: {len(full)} chars in {stream_ms}ms (total: {total_ms}ms)")
        print(f"   \"{full[:100]}{'...' if len(full) > 100 else ''}\"")

    return EventSourceResponse(event_stream())


@router.post("/voice/text")
async def text_voice_chat(
    project_id: str = Form(...),
    question: str = Form(...),
    session: AsyncSession = Depends(get_session),
):
    """Same as /voice but accepts text instead of audio — for testing without a mic."""
    # Reuse the same logic but skip transcription
    provider = get_ai_provider()
    print(f"\n[VOICE/TEXT] project: {project_id[:16]}... | \"{question[:60]}\"")

    # Get project context
    meetings = (
        await session.exec(select(Meeting).where(Meeting.project_id == project_id))
    ).all()
    meeting_ids = [m.id for m in meetings]

    context_parts: list[str] = []

    master = (
        await session.exec(
            select(FileDoc)
            .where(FileDoc.project_id == project_id, FileDoc.kind == "master")
            .order_by(FileDoc.version.desc())
            .limit(1)
        )
    ).first()
    if master:
        context_parts.append(f"[Master Document]\n{master.content}")

    if meeting_ids:
        all_segs = (
            await session.exec(
                select(TranscriptSegment).where(
                    TranscriptSegment.meeting_id.in_(meeting_ids)
                )
            )
        ).all()
        ql = question.lower()
        matched = [s for s in all_segs if any(w in s.text.lower() for w in ql.split())]
        for seg in matched[:8]:
            context_parts.append(f"[seg:{seg.id} | {seg.speaker}] {seg.text}")

    async def event_stream():
        full = ""
        yield {"data": json.dumps({"type": "transcription", "text": question})}
        async for chunk in provider.chat_stream(
            [{"role": "user", "content": question}],
            context_parts,
        ):
            full += chunk
            yield {"data": json.dumps({"type": "answer", "text": chunk})}
        yield {"data": json.dumps({"type": "done"})}
        print(f"   [OK] {len(full)} chars")

    return EventSourceResponse(event_stream())
