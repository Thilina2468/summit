"""Voice endpoint — record audio → Whisper transcribe → RAG chat → answer."""

import base64
import json
import math
import time

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from motor.motor_asyncio import AsyncIOMotorDatabase
from sse_starlette.sse import EventSourceResponse

from app.ai import get_ai_provider
from app.ai.provider import AIProvider, TTSError
from app.db.models import Conversation, Message
from app.db.mongo import get_db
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
    db: AsyncIOMotorDatabase = Depends(get_db),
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

    # ── Step 2: Transcribe with provider (Whisper or fallback) ──
    print("   [STEP] Transcribing with Whisper...")
    t1 = time.time()
    transcribed = await provider.transcribe(audio_bytes, mime)
    user_question = " ".join(s.text for s in transcribed.segments[:2]).strip()

    t_transcribe = int((time.time() - t1) * 1000)
    print(f"   [OK] Transcribed in {t_transcribe}ms: \"{user_question}\"")

    if not user_question:
        return {"error": "No speech detected", "transcription": ""}

    # ── Step 3: Search project context (segments + master doc) ──
    print("   [STEP] Searching project context...")

    # Get all meetings for this project
    meetings = await db.meetings.find({"project_id": project_id}).to_list(None)
    meeting_ids = [m["_id"] for m in meetings]

    context_parts: list[str] = []

    # Get master doc
    master = await db.files.find_one(
        {"project_id": project_id, "kind": "master"},
        sort=[("version", -1)],
    )
    if master:
        context_parts.append(f"[Master Document]\n{master['content']}")

    # Get summaries
    summaries = await db.files.find(
        {"project_id": project_id, "kind": "summary"}
    ).to_list(None)
    for s in summaries[:3]:
        context_parts.append(f"[Summary: {s['title']}]\n{s['content']}")

    # Search transcript segments by keyword
    if meeting_ids:
        all_segs = await db.transcript_segments.find(
            {"meeting_id": {"$in": meeting_ids}}
        ).to_list(None)

        # Keyword match
        ql = user_question.lower()
        matched = [s for s in all_segs if any(w in s["text"].lower() for w in ql.split())]

        # Vector match if embeddings exist
        embedded = [s for s in all_segs if s.get("embedding")]
        if embedded:
            try:
                [query_vec] = await provider.embed([user_question])
                scored = []
                for seg in embedded:
                    seg_vec = json.loads(seg["embedding"])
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
            m = next((mt for mt in meetings if mt["_id"] == seg["meeting_id"]), None)
            mtitle = m.get("title") if m else "Unknown"
            mins = seg["start_ms"] // 60000
            secs = (seg["start_ms"] % 60000) // 1000
            context_parts.append(
                f"[seg:{seg['_id']} | meeting:{mtitle} | {mins:02d}:{secs:02d} | {seg['speaker']}]\n{seg['text']}"
            )

    print(f"   [OK] {len(context_parts)} context chunks found")

    # ── Step 4: Get or create conversation ──
    existing_conv = await db.conversations.find_one({"project_id": project_id})
    conv_id = existing_conv["_id"] if existing_conv else conversation_id()
    if not existing_conv:
        await db.conversations.insert_one(
            Conversation(_id=conv_id, project_id=project_id).model_dump(by_alias=True)
        )

    # Save user message
    await db.messages.insert_one(
        Message(
            _id=message_id(),
            conversation_id=conv_id,
            role="user",
            content=f"[voice] {user_question}",
        ).model_dump(by_alias=True)
    )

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
        await db.messages.insert_one(
            Message(
                _id=message_id(),
                conversation_id=conv_id,
                role="assistant",
                content=full,
            ).model_dump(by_alias=True)
        )

        total_ms = int((time.time() - t0) * 1000)
        stream_ms = int((time.time() - start_stream) * 1000)
        print(f"   [OK] Answer: {len(full)} chars in {stream_ms}ms (total: {total_ms}ms)")
        print(f"   \"{full[:100]}{'...' if len(full) > 100 else ''}\"")

    return EventSourceResponse(event_stream())


@router.post("/voice/text")
async def text_voice_chat(
    project_id: str = Form(...),
    question: str = Form(...),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Same as /voice but accepts text instead of audio — for testing without a mic."""
    # Reuse the same logic but skip transcription
    provider = get_ai_provider()
    print(f"\n[VOICE/TEXT] project: {project_id[:16]}... | \"{question[:60]}\"")

    # Get project context
    meetings = await db.meetings.find({"project_id": project_id}).to_list(None)
    meeting_ids = [m["_id"] for m in meetings]

    context_parts: list[str] = []

    master = await db.files.find_one(
        {"project_id": project_id, "kind": "master"},
        sort=[("version", -1)],
    )
    if master:
        context_parts.append(f"[Master Document]\n{master['content']}")

    if meeting_ids:
        all_segs = await db.transcript_segments.find(
            {"meeting_id": {"$in": meeting_ids}}
        ).to_list(None)
        ql = question.lower()
        matched = [s for s in all_segs if any(w in s["text"].lower() for w in ql.split())]
        for seg in matched[:8]:
            context_parts.append(f"[seg:{seg['_id']} | {seg['speaker']}] {seg['text']}")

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


async def _build_context(
    provider: AIProvider,
    db: AsyncIOMotorDatabase,
    project_id: str,
    user_question: str,
) -> list[str]:
    """Assemble RAG context (master doc + summaries + matched segments)."""
    context_parts: list[str] = []
    meetings = await db.meetings.find({"project_id": project_id}).to_list(None)
    meeting_ids = [m["_id"] for m in meetings]

    master = await db.files.find_one(
        {"project_id": project_id, "kind": "master"},
        sort=[("version", -1)],
    )
    if master:
        context_parts.append(f"[Master Document]\n{master['content']}")

    summaries = await db.files.find(
        {"project_id": project_id, "kind": "summary"}
    ).to_list(None)
    for s in summaries[:3]:
        context_parts.append(f"[Summary: {s['title']}]\n{s['content']}")

    if meeting_ids:
        all_segs = await db.transcript_segments.find(
            {"meeting_id": {"$in": meeting_ids}}
        ).to_list(None)
        ql = user_question.lower()
        matched = [s for s in all_segs if any(w in s["text"].lower() for w in ql.split())]
        embedded = [s for s in all_segs if s.get("embedding")]
        if embedded:
            try:
                [query_vec] = await provider.embed([user_question])
                scored = []
                for seg in embedded:
                    seg_vec = json.loads(seg["embedding"])
                    score = _cosine(query_vec, seg_vec)
                    scored.append((seg, score))
                scored.sort(key=lambda x: x[1], reverse=True)
                for seg, _ in scored[:5]:
                    if seg not in matched:
                        matched.append(seg)
            except Exception:
                pass

        for seg in matched[:8]:
            m = next((mt for mt in meetings if mt["_id"] == seg["meeting_id"]), None)
            mtitle = m.get("title") if m else "Unknown"
            mins = seg["start_ms"] // 60000
            secs = (seg["start_ms"] % 60000) // 1000
            context_parts.append(
                f"[seg:{seg['_id']} | meeting:{mtitle} | {mins:02d}:{secs:02d} | {seg['speaker']}]\n{seg['text']}"
            )
    return context_parts


@router.post("/voice/full")
async def voice_full(
    audio: UploadFile = File(...),
    project_id: str = Form(...),
    voice: str = Form("troy"),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, str]:
    """
    Single-shot voice → answer → speech pipeline:

    1. Receive mic audio (multipart).
    2. Transcribe via Whisper.
    3. Build RAG context.
    4. Accumulate the full chat answer (no streaming).
    5. Synthesize the answer via Groq Orpheus TTS.
    6. Return one JSON payload with transcription, answer and base64 WAV.
    """
    provider = get_ai_provider()
    t0 = time.time()

    audio_bytes = await audio.read()
    mime = audio.content_type or "audio/webm"
    print(f"\n[VOICE/FULL] {len(audio_bytes)}B ({mime}) project={project_id[:16]}…")

    transcribed = await provider.transcribe(audio_bytes, mime)
    user_question = " ".join(s.text for s in transcribed.segments[:2]).strip()
    if not user_question:
        raise HTTPException(status_code=422, detail="No speech detected")

    context_parts = await _build_context(provider, db, project_id, user_question)

    existing_conv = await db.conversations.find_one({"project_id": project_id})
    conv_id = existing_conv["_id"] if existing_conv else conversation_id()
    if not existing_conv:
        await db.conversations.insert_one(
            Conversation(_id=conv_id, project_id=project_id).model_dump(by_alias=True)
        )
    await db.messages.insert_one(
        Message(
            _id=message_id(),
            conversation_id=conv_id,
            role="user",
            content=f"[voice] {user_question}",
        ).model_dump(by_alias=True)
    )

    full_answer = ""
    async for chunk in provider.chat_stream(
        [{"role": "user", "content": user_question}],
        context_parts,
    ):
        full_answer += chunk
    full_answer = full_answer.strip() or "I do not have a response for that yet."

    await db.messages.insert_one(
        Message(
            _id=message_id(),
            conversation_id=conv_id,
            role="assistant",
            content=full_answer,
        ).model_dump(by_alias=True)
    )

    try:
        wav_bytes = await provider.synthesize(full_answer, voice=voice)
    except TTSError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    total_ms = int((time.time() - t0) * 1000)
    print(f"   [OK] full pipeline: {len(full_answer)} chars + {len(wav_bytes)}B wav in {total_ms}ms")

    return {
        "transcription": user_question,
        "answer": full_answer,
        "audio_base64": base64.b64encode(wav_bytes).decode("ascii"),
    }
