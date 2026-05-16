"""Audio upload + presigned download routes for meeting recordings."""

from __future__ import annotations

from typing import Final

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.db.mongo import get_db
from app.storage import presigned_get, upload_bytes

router = APIRouter(prefix="/meetings", tags=["audio"])

# MIME → file extension mapping for recorded audio.
_MIME_TO_EXT: Final[dict[str, str]] = {
    "audio/webm": "webm",
    "audio/webm;codecs=opus": "webm",
    "audio/ogg": "ogg",
    "audio/ogg;codecs=opus": "ogg",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/wave": "wav",
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/mp4": "m4a",
    "audio/x-m4a": "m4a",
    "audio/aac": "m4a",
}

_DEFAULT_EXT: Final[str] = "webm"
_DEFAULT_CONTENT_TYPE: Final[str] = "audio/webm"
_PRESIGN_EXPIRES_SECONDS: Final[int] = 3600


def _ext_for_mime(mime: str | None) -> str:
    """Resolve a file extension from a MIME type, defaulting to webm."""
    if not mime:
        return _DEFAULT_EXT
    return _MIME_TO_EXT.get(mime.lower(), _DEFAULT_EXT)


@router.post("/{mid}/audio")
async def upload_audio(
    mid: str,
    audio: UploadFile = File(...),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, str]:
    """Upload a meeting's audio recording to object storage."""
    settings = get_settings()

    meeting = await db.meetings.find_one({"_id": mid})
    if meeting is None:
        raise HTTPException(status_code=404, detail="meeting not found")

    content_type = audio.content_type or _DEFAULT_CONTENT_TYPE
    ext = _ext_for_mime(content_type)
    key = f"{mid}.{ext}"

    data = await audio.read()
    if not data:
        raise HTTPException(status_code=400, detail="empty audio payload")

    await upload_bytes(
        bucket=settings.s3_bucket_recordings,
        key=key,
        data=data,
        content_type=content_type,
    )

    await db.meetings.update_one({"_id": mid}, {"$set": {"audio_key": key}})

    return {"audio_key": key}


@router.get("/{mid}/audio")
async def get_audio_url(
    mid: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, str]:
    """Return a presigned URL for the meeting's audio recording."""
    settings = get_settings()

    meeting = await db.meetings.find_one({"_id": mid})
    if meeting is None:
        raise HTTPException(status_code=404, detail="meeting not found")

    key = meeting.get("audio_key")
    if not key:
        raise HTTPException(status_code=404, detail="no audio for meeting")

    url = await presigned_get(
        bucket=settings.s3_bucket_recordings,
        key=key,
        expires_in=_PRESIGN_EXPIRES_SECONDS,
    )
    return {"url": url}
