"""Voice endpoint — record audio → Whisper transcribe → RAG chat → answer → TTS."""

import base64
import json
import math
import re
import time
import tempfile
import os

from fastapi import APIRouter, Depends, UploadFile, File, Form
from fastapi.responses import Response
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
    Decision,
    ActionItem,
    Blocker,
    Source,
    Project,
)
from app.ids import conversation_id, message_id, segment_id

router = APIRouter(tags=["voice"])

# TTS voice config — Orpheus v1 English on Groq
TTS_MODEL = "canopylabs/orpheus-v1-english"
TTS_VOICE = "daniel"


async def build_project_context(session, project_id: str, question: str = "") -> list[str]:
    """Build comprehensive context from ALL project data."""
    context = []
    project = await session.get(Project, project_id)
    if project:
        context.append(f"[Project: {project.name}]\nCategory: {project.category}\nDescription: {project.description or 'N/A'}")
    meetings = (await session.exec(select(Meeting).where(Meeting.project_id == project_id))).all()
    mids = [m.id for m in meetings]
    if meetings:
        context.append("[Meetings]\n" + "\n".join(f"- {m.title} ({m.status}, {m.type})" for m in meetings))
    if not mids:
        return context
    for mid in mids:
        sources = (await session.exec(select(Source).where(Source.meeting_id == mid))).all()
        for src in sources:
            if src.content and len(src.content.strip()) > 5:
                context.append(f"[Source: {src.name}]\n{src.content[:4000]}")
    all_segs = (await session.exec(select(TranscriptSegment).where(TranscriptSegment.meeting_id.in_(mids)).order_by(TranscriptSegment.start_ms))).all()
    if all_segs:
        for m in meetings:
            m_segs = [s for s in all_segs if s.meeting_id == m.id]
            if m_segs:
                transcript = "\n".join(f"[{s.speaker}] {s.text}" for s in m_segs[:30])
                context.append(f"[Transcript: {m.title}]\n{transcript}")
    all_decisions = []
    for mid in mids:
        decs = (await session.exec(select(Decision).where(Decision.meeting_id == mid))).all()
        all_decisions.extend(decs)
    if all_decisions:
        context.append("[Decisions]\n" + "\n".join(f"- {d.statement} (status: {d.status})" for d in all_decisions))
    actions = (await session.exec(select(ActionItem).where(ActionItem.project_id == project_id))).all()
    if actions:
        context.append("[Action Items]\n" + "\n".join(f"- {a.title} | Owner: {a.owner_speaker or '?'} | Due: {a.due_date or 'TBD'} | Status: {a.status}" for a in actions))
    blockers = (await session.exec(select(Blocker).where(Blocker.project_id == project_id))).all()
    if blockers:
        context.append("[Blockers]\n" + "\n".join(f"- {b.description} | Owner: {b.owner or '?'} | Status: {b.status}" for b in blockers))
    master = (await session.exec(select(FileDoc).where(FileDoc.project_id == project_id, FileDoc.kind == "master").order_by(FileDoc.version.desc()).limit(1))).first()
    if master:
        context.append(f"[Master Document]\n{master.content[:3000]}")
    files = (await session.exec(select(FileDoc).where(FileDoc.project_id == project_id, FileDoc.kind != "master"))).all()
    for f in files[:5]:
        if f.content:
            context.append(f"[{f.kind.title()}: {f.title}]\n{f.content[:2000]}")
    return context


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
                language="en",
                temperature=0.0,
                prompt="Meeting transcript. Speakers discuss project updates, decisions, action items, timelines, sprint review.",
            )
        user_question = str(transcription).strip()
    finally:
        os.unlink(tmp_path)

    t_transcribe = int((time.time() - t1) * 1000)
    print(f"   [OK] Transcribed in {t_transcribe}ms: \"{user_question}\"")

    if not user_question:
        return {"error": "No speech detected", "transcription": ""}

    # ── Step 3: Search project context (segments + master doc) ──
    print("   [STEP] Building project context...")
    context_parts = await build_project_context(session, project_id, user_question)
    print(f"   [OK] {len(context_parts)} context chunks")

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
    context_parts = await build_project_context(session, project_id, question)

    async def event_stream():
        full = ""
        yield {"data": json.dumps({"type": "transcription", "text": question})}
        async for chunk in provider.chat_stream(
            [{"role": "user", "content": question}],
            context_parts,
        ):
            full += chunk
            yield {"data": json.dumps({"type": "answer", "text": chunk})}
        yield {"data": json.dumps({"type": "done", "full_text": full})}
        print(f"   [OK] {len(full)} chars")

    return EventSourceResponse(event_stream())


def _strip_seg_tags(text: str) -> str:
    """Remove any [seg:...] citation tags from text."""
    return re.sub(r"\[seg:\w+\]", "", text).strip()


def _generate_tts(text: str) -> bytes | None:
    """Generate TTS audio via Groq Orpheus. Returns WAV bytes or None on failure."""
    from groq import Groq
    from app.config import get_settings

    settings = get_settings()
    if not settings.groq_api_key:
        return None
    try:
        # Orpheus has input limits — truncate to ~2000 chars (~300 words)
        clean = text[:2000]
        client = Groq(api_key=settings.groq_api_key)
        response = client.audio.speech.create(
            model=TTS_MODEL,
            input=clean,
            voice=TTS_VOICE,
            response_format="wav",
        )
        audio = response.read()
        print(f"   [TTS] Generated {len(audio)} bytes WAV for {len(clean)} chars")
        return audio
    except Exception as e:
        print(f"   [WARN] TTS failed: {type(e).__name__}: {e}")
        return None


@router.post("/voice/tts")
async def text_to_speech(text: str = Form(...)):
    """Convert text to speech audio via Groq PlayAI TTS."""
    t0 = time.time()
    clean = _strip_seg_tags(text)
    audio_bytes = _generate_tts(clean)
    if not audio_bytes:
        return {"error": "TTS generation failed"}
    ms = int((time.time() - t0) * 1000)
    print(f"[TTS] Generated {len(audio_bytes)} bytes in {ms}ms")
    return Response(content=audio_bytes, media_type="audio/wav")


@router.post("/voice/full")
async def voice_full_pipeline(
    project_id: str = Form(...),
    question: str = Form(default=""),
    audio: UploadFile | None = File(default=None),
    session: AsyncSession = Depends(get_session),
):
    """
    Full voice pipeline with TTS output:
    1. Transcribe audio (if provided) or use text question
    2. RAG search for context
    3. Generate AI answer
    4. Generate TTS audio of the answer
    5. Return text + audio as SSE (audio as base64 WAV in final event)
    """
    provider = get_ai_provider()
    t0 = time.time()

    # ── Step 1: Get user question ──
    user_question = question.strip()
    if audio and not user_question:
        audio_bytes = await audio.read()
        mime = audio.content_type or "audio/webm"
        print(f"\n[VOICE/FULL] Transcribing {len(audio_bytes)} bytes...")

        from groq import Groq
        from app.config import get_settings
        settings = get_settings()
        groq_client = Groq(api_key=settings.groq_api_key)

        ext = "webm" if "webm" in mime else "wav" if "wav" in mime else "mp3"
        with tempfile.NamedTemporaryFile(suffix=f".{ext}", delete=False) as f:
            f.write(audio_bytes)
            tmp_path = f.name
        try:
            with open(tmp_path, "rb") as af:
                transcription = groq_client.audio.transcriptions.create(
                    file=(f"audio.{ext}", af),
                    model="whisper-large-v3-turbo",
                    response_format="text",
                    language="en",
                    temperature=0.0,
                    prompt="Meeting transcript. Speakers discuss project updates, decisions, action items, timelines, sprint review.",
                )
            user_question = str(transcription).strip()
        finally:
            os.unlink(tmp_path)

    if not user_question:
        return {"error": "No question provided"}

    print(f"[VOICE/FULL] Q: \"{user_question[:80]}\"")

    # ── Step 2: Get project context ──
    context_parts = await build_project_context(session, project_id, user_question)

    # ── Step 3: Stream answer + generate TTS ──
    async def event_stream():
        full = ""
        yield {"data": json.dumps({"type": "transcription", "text": user_question})}

        async for chunk in provider.chat_stream(
            [{"role": "user", "content": user_question}],
            context_parts,
        ):
            full += chunk
            yield {"data": json.dumps({"type": "answer", "text": chunk})}

        # Clean the full answer
        clean_answer = _strip_seg_tags(full)
        yield {"data": json.dumps({"type": "answer_done", "full_text": clean_answer})}

        # ── Step 4: Generate TTS audio ──
        print(f"   [STEP] Generating TTS for {len(clean_answer)} chars...")
        tts_start = time.time()
        audio_bytes = _generate_tts(clean_answer)

        if audio_bytes:
            audio_b64 = base64.b64encode(audio_bytes).decode("ascii")
            tts_ms = int((time.time() - tts_start) * 1000)
            print(f"   [OK] TTS: {len(audio_bytes)} bytes in {tts_ms}ms")
            yield {"data": json.dumps({
                "type": "audio",
                "format": "wav",
                "data": audio_b64,
                "duration_estimate_ms": int(len(audio_bytes) / 32000 * 1000),  # rough estimate for 16kHz mono WAV
            })}
        else:
            yield {"data": json.dumps({"type": "audio_unavailable"})}

        yield {"data": json.dumps({"type": "done"})}
        total_ms = int((time.time() - t0) * 1000)
        print(f"   [OK] Full pipeline: {total_ms}ms")

    return EventSourceResponse(event_stream())


@router.post("/meetings/transcribe")
async def transcribe_meeting(
    audio: UploadFile = File(...),
    meeting_id: str = Form(default=""),
    project_id: str = Form(default=""),
    session: AsyncSession = Depends(get_session),
):
    """
    Transcribe full meeting audio with Whisper.
    Returns segments with timestamps and speaker labels.
    Saves segments to DB if meeting_id is provided.
    """
    t0 = time.time()
    audio_bytes = await audio.read()
    mime = audio.content_type or "audio/webm"
    print(f"\n[TRANSCRIBE] {len(audio_bytes)} bytes ({mime})")

    if len(audio_bytes) < 1000:
        return {"error": "Audio too short", "segments": []}

    from groq import Groq
    from app.config import get_settings
    settings = get_settings()
    client = Groq(api_key=settings.groq_api_key)

    ext = "webm" if "webm" in mime else "wav" if "wav" in mime else "mp3"
    with tempfile.NamedTemporaryFile(suffix=f".{ext}", delete=False) as f:
        f.write(audio_bytes)
        tmp_path = f.name

    try:
        with open(tmp_path, "rb") as af:
            result = client.audio.transcriptions.create(
                file=(f"meeting.{ext}", af),
                model="whisper-large-v3-turbo",
                response_format="verbose_json",
                timestamp_granularities=["segment"],
                language="en",
                temperature=0.0,
                prompt="Meeting transcript. Speakers discuss project updates, decisions, action items, timelines, sprint review.",
            )
    finally:
        os.unlink(tmp_path)

    raw_segments = getattr(result, "segments", []) or []
    full_text = getattr(result, "text", "") or ""
    language = getattr(result, "language", "en") or "en"

    # Filter out low-confidence segments (hallucination noise)
    def _is_noise(seg) -> bool:
        no_speech = getattr(seg, "no_speech_prob", None) or seg.get("no_speech_prob", 0) if not hasattr(seg, "no_speech_prob") else seg.no_speech_prob
        if no_speech > 0.9:
            return True
        text = (getattr(seg, "text", "") if hasattr(seg, "text") else seg.get("text", "")).strip()
        if not text:
            return True
        non_ascii = sum(1 for c in text if ord(c) > 127)
        if len(text) > 0 and non_ascii / len(text) > 0.30:
            return True
        return False

    raw_segments = [s for s in raw_segments if not _is_noise(s)]

    t_transcribe = int((time.time() - t0) * 1000)
    print(f"   [OK] Transcribed in {t_transcribe}ms: {len(raw_segments)} segments, {len(full_text)} chars")

    # Build segments with speaker assignment based on pause detection
    raw_parsed = []
    prev_end = 0
    speaker_idx = 0
    speaker_names = ["Speaker 1", "Speaker 2", "Speaker 3", "Speaker 4"]

    for seg in raw_segments:
        start_ms = int(getattr(seg, "start", 0) * 1000) if hasattr(seg, "start") else int(seg.get("start", 0) * 1000)
        end_ms = int(getattr(seg, "end", 0) * 1000) if hasattr(seg, "end") else int(seg.get("end", 0) * 1000)
        text = (getattr(seg, "text", "") if hasattr(seg, "text") else seg.get("text", "")).strip()

        if not text:
            continue

        # Switch speaker on long pauses (>2s gap)
        gap = start_ms - prev_end
        if gap > 2000 and prev_end > 0:
            speaker_idx = (speaker_idx + 1) % len(speaker_names)
        prev_end = end_ms

        raw_parsed.append({
            "speaker": speaker_names[speaker_idx],
            "text": text,
            "start_ms": start_ms,
            "end_ms": end_ms,
        })

    # Merge consecutive segments from the same speaker
    segments = []
    for seg in raw_parsed:
        if segments and segments[-1]["speaker"] == seg["speaker"]:
            segments[-1]["text"] += " " + seg["text"]
            segments[-1]["end_ms"] = seg["end_ms"]
        else:
            segments.append(dict(seg))

    # Save to DB if meeting_id provided
    saved = 0
    if meeting_id:
        for seg in segments:
            sid = segment_id()
            session.add(TranscriptSegment(
                id=sid,
                meeting_id=meeting_id,
                start_ms=seg["start_ms"],
                end_ms=seg["end_ms"],
                speaker=seg["speaker"],
                text=seg["text"],
            ))
            saved += 1
        if saved:
            await session.commit()
            print(f"   [DB] Saved {saved} segments to meeting {meeting_id[:16]}")

    total_ms = int((time.time() - t0) * 1000)
    print(f"   [OK] Total: {total_ms}ms, {len(segments)} segments")

    return {
        "segments": segments,
        "language": language,
        "duration_ms": segments[-1]["end_ms"] if segments else 0,
        "segment_count": len(segments),
        "saved": saved,
    }


@router.post("/meetings/refine-transcript")
async def refine_transcript(
    raw_text: str = Form(...),
    speaker_count: int = Form(default=1),
):
    provider = get_ai_provider()
    t0 = time.time()
    prompt = f"""You are a transcript editor. Clean up this raw meeting transcript.
RULES:
- Remove any non-English text
- Remove filler sounds, repeated nonsense, and artifacts
- Keep ALL meaningful English content
- Maintain speaker labels exactly as they are
- Fix obvious transcription errors
- If entirely noise, return: [No meaningful content detected]
- There are approximately {speaker_count} speaker(s)

RAW TRANSCRIPT:
{raw_text}

CLEANED TRANSCRIPT:"""
    full = ""
    async for chunk in provider.chat_stream([{"role": "user", "content": prompt}], []):
        full += chunk
    ms = int((time.time() - t0) * 1000)
    print(f"[REFINE] {len(raw_text)} chars -> {len(full)} chars in {ms}ms")
    return {"refined": full.strip()}
