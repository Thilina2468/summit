"""Meeting attachment routes — file uploads to Garage + URL ingestion as FileDocs."""

from __future__ import annotations

from typing import Final

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.db.models import FileDoc
from app.db.mongo import get_db, to_response_list
from app.ids import file_id
from app.storage import delete_object, upload_bytes

router = APIRouter(tags=["attachments"])

_SOURCE_KIND: Final[str] = "source"
_DEFAULT_CONTENT_TYPE: Final[str] = "application/octet-stream"
_MAX_FILE_BYTES: Final[int] = 50 * 1024 * 1024  # 50 MB hard cap
_URL_SCHEMES: Final[tuple[str, ...]] = ("http://", "https://")


def _extension_from_filename(filename: str | None) -> str:
    """Return a lowercase extension (no dot) from a filename, defaulting to 'bin'."""
    if not filename:
        return "bin"
    _, _, ext = filename.rpartition(".")
    if not ext or ext == filename:
        return "bin"
    return ext.lower()


def _is_url(value: str) -> bool:
    return value.lower().startswith(_URL_SCHEMES)


@router.post("/meetings/{mid}/attachments", status_code=201)
async def create_attachment(
    mid: str,
    file: UploadFile | None = File(default=None),
    url: str | None = Form(default=None),
    title: str | None = Form(default=None),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, str]:
    """Attach a file (multipart) or a URL (form field) to a meeting as a source FileDoc."""
    if (file is None) == (url is None):
        raise HTTPException(
            status_code=400,
            detail="provide exactly one of: multipart 'file' or form 'url'",
        )

    meeting = await db.meetings.find_one({"_id": mid})
    if meeting is None:
        raise HTTPException(status_code=404, detail="meeting not found")

    project_id: str = meeting["project_id"]
    new_id = file_id()

    if file is not None:
        data = await file.read()
        if not data:
            raise HTTPException(status_code=400, detail="empty file payload")
        if len(data) > _MAX_FILE_BYTES:
            raise HTTPException(status_code=413, detail="file exceeds 50MB limit")

        ext = _extension_from_filename(file.filename)
        key = f"{mid}/{new_id}.{ext}"
        content_type = file.content_type or _DEFAULT_CONTENT_TYPE

        settings = get_settings()
        await upload_bytes(
            bucket=settings.s3_bucket_attachments,
            key=key,
            data=data,
            content_type=content_type,
        )

        doc = FileDoc(
            _id=new_id,
            project_id=project_id,
            meeting_id=mid,
            kind=_SOURCE_KIND,
            title=title or file.filename or key,
            content=key,
        )
        await db.files.insert_one(doc.model_dump(by_alias=True))
        return {"id": doc.id, "key": key, "title": doc.title}

    assert url is not None
    cleaned = url.strip()
    if not cleaned or not _is_url(cleaned):
        raise HTTPException(status_code=400, detail="invalid URL — must start with http(s)://")

    doc = FileDoc(
        _id=new_id,
        project_id=project_id,
        meeting_id=mid,
        kind=_SOURCE_KIND,
        title=title or cleaned,
        content=cleaned,
    )
    await db.files.insert_one(doc.model_dump(by_alias=True))
    return {"id": doc.id, "key": "", "title": doc.title}


@router.get("/meetings/{mid}/attachments")
async def list_attachments(
    mid: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, list[dict]]:
    """List all source attachments for a meeting (newest first)."""
    docs = await (
        db.files.find({"meeting_id": mid, "kind": _SOURCE_KIND})
        .sort("created_at", -1)
        .to_list(None)
    )
    return {"attachments": to_response_list(docs)}


@router.delete("/attachments/{aid}")
async def delete_attachment(
    aid: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, bool]:
    """Delete an attachment FileDoc and, if it's a file, its S3 object."""
    doc = await db.files.find_one({"_id": aid, "kind": _SOURCE_KIND})
    if doc is None:
        raise HTTPException(status_code=404, detail="attachment not found")

    content = doc.get("content")
    if isinstance(content, str) and content and not _is_url(content):
        settings = get_settings()
        try:
            await delete_object(bucket=settings.s3_bucket_attachments, key=content)
        except Exception:
            # Best-effort — proceed to remove the DB record even if S3 delete fails.
            pass

    await db.files.delete_one({"_id": aid})
    return {"deleted": True}
