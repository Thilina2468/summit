"""Live chunked transcription — POST audio chunks, get back segments.

Frontend records via `MediaRecorder` and slices audio every ~5s, posting each
slice to `POST /meetings/{mid}/transcribe-chunk`. Each chunk is independently
sent to Groq Whisper; the resulting text becomes ONE transcript segment with
the wall-clock `start_ms` provided by the client.

A companion SSE endpoint at `GET /meetings/{mid}/transcribe-stream` polls Mongo
every ~500ms and emits the full sorted segment list, so a second client can
watch the live transcript without participating in the upload loop.
"""

from __future__ import annotations

import asyncio
import json
import os
import tempfile
import time
from collections.abc import AsyncGenerator

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from motor.motor_asyncio import AsyncIOMotorDatabase
from sse_starlette.sse import EventSourceResponse

from app.ai import get_ai_provider
from app.db.models import TranscriptSegment
from app.db.mongo import get_db, to_response
from app.ids import segment_id

router = APIRouter(prefix="/meetings", tags=["transcribe"])

# Default chunk length when the client doesn't specify one.
_DEFAULT_CHUNK_MS: int = 5000

# SSE poll interval for the watch endpoint.
_POLL_INTERVAL_SEC: float = 0.5


def _ext_for_mime(mime_type: str) -> str:
    """Mirror the mime→ext mapping used in voice.py / groq_provider."""
    if "webm" in mime_type:
        return "webm"
    if "ogg" in mime_type:
        return "ogg"
    if "mp4" in mime_type or "m4a" in mime_type:
        return "m4a"
    if "mpeg" in mime_type or "mp3" in mime_type:
        return "mp3"
    return "wav"


@router.post("/{mid}/transcribe-chunk")
async def transcribe_chunk(
    mid: str,
    audio: UploadFile = File(...),
    start_ms: int = Form(...),
    duration_ms: int | None = Form(None),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, list[dict[str, object]]]:
    """Transcribe one ~5s audio chunk and persist it as a transcript segment.

    Args:
        mid: meeting id.
        audio: raw audio blob from `MediaRecorder` (webm/opus by default).
        start_ms: wall-clock offset of this chunk's start within the meeting.
        duration_ms: optional precise duration of the chunk; defaults to 5000.

    Returns:
        `{"segments": [<segment-as-response-dict>]}` — a list because future
        diarization may split one chunk into multiple speaker turns.
    """
    meeting = await db.meetings.find_one({"_id": mid})
    if meeting is None:
        raise HTTPException(status_code=404, detail="meeting not found")

    provider = get_ai_provider()
    audio_bytes = await audio.read()
    mime = audio.content_type or "audio/webm"
    ext = _ext_for_mime(mime)

    if not audio_bytes:
        raise HTTPException(status_code=400, detail="empty audio chunk")

    # Write to a temp file so the Groq SDK (and any future ffmpeg probe) can
    # read it by path — matches the pattern in voice.py / groq_provider.
    tmp_path: str | None = None
    text: str = ""
    try:
        t0 = time.time()
        with tempfile.NamedTemporaryFile(suffix=f".{ext}", delete=False) as f:
            f.write(audio_bytes)
            tmp_path = f.name

        # Provider abstraction takes (bytes, mime) — the temp file is here so
        # that future direct-SDK paths or local fallbacks can reuse it.
        result = await provider.transcribe(audio_bytes, mime)
        text = " ".join(seg.text for seg in result.segments).strip()
        latency_ms = int((time.time() - t0) * 1000)
        print(
            f"[TRANSCRIBE] mtg={mid[:12]} chunk={len(audio_bytes)}B "
            f"start={start_ms}ms latency={latency_ms}ms text=\"{text[:60]}\""
        )
    finally:
        if tmp_path is not None and os.path.exists(tmp_path):
            try:
                os.unlink(tmp_path)
            except OSError:
                pass

    # Skip empty transcriptions — don't pollute the timeline.
    if not text:
        return {"segments": []}

    chunk_ms = duration_ms if duration_ms is not None and duration_ms > 0 else _DEFAULT_CHUNK_MS
    segment = TranscriptSegment(
        _id=segment_id(),
        meeting_id=mid,
        start_ms=start_ms,
        end_ms=start_ms + chunk_ms,
        speaker="Speaker",
        text=text,
        confidence=None,
    )
    doc = segment.model_dump(by_alias=True)
    await db.transcript_segments.insert_one(doc)

    response_doc = to_response(doc)
    return {"segments": [response_doc] if response_doc is not None else []}


@router.get("/{mid}/transcribe-stream")
async def transcribe_stream(
    mid: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> EventSourceResponse:
    """SSE — emit the full sorted segment list for a meeting every ~500ms.

    Lets a passive viewer (e.g. a second tab, an observer dashboard) watch the
    live transcript without uploading audio. Polls Mongo for simplicity; for
    higher fan-out we'd switch to a change-stream watcher.
    """
    meeting = await db.meetings.find_one({"_id": mid})
    if meeting is None:
        raise HTTPException(status_code=404, detail="meeting not found")

    async def event_stream() -> AsyncGenerator[dict[str, str], None]:
        last_count = -1
        last_last_id: str | None = None
        while True:
            cursor = db.transcript_segments.find({"meeting_id": mid}).sort("start_ms", 1)
            segs: list[dict[str, object]] = await cursor.to_list(None)
            count = len(segs)
            tail_id = str(segs[-1]["_id"]) if segs else None

            # Only emit when something changed — avoids busy-looping clients.
            if count != last_count or tail_id != last_last_id:
                payload = [to_response(s) for s in segs]
                yield {
                    "data": json.dumps(
                        {"type": "segments", "segments": payload, "count": count}
                    )
                }
                last_count = count
                last_last_id = tail_id

            await asyncio.sleep(_POLL_INTERVAL_SEC)

    return EventSourceResponse(event_stream())
