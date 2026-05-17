"""File upload + listing for meeting sources."""

import os
import time

from fastapi import APIRouter, Depends, File, Form, UploadFile
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.db.engine import get_session
from app.db.models import Source
from app.ids import source_id

router = APIRouter(tags=["sources"])

UPLOAD_DIR = os.path.join("data", "sources")
os.makedirs(UPLOAD_DIR, exist_ok=True)

ALLOWED_TYPES = {
    "text/plain": "txt",
    "text/markdown": "md",
    "text/csv": "csv",
    "application/pdf": "pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    "application/msword": "doc",
}

TEXT_TYPES = {"txt", "md", "csv"}


@router.post("/meetings/{meeting_id}/sources")
async def upload_source(
    meeting_id: str,
    project_id: str = Form(...),
    file: UploadFile = File(...),
    session: AsyncSession = Depends(get_session),
) -> dict:
    content_type = file.content_type or ""
    file_ext = ALLOWED_TYPES.get(content_type, "")
    if not file_ext and file.filename:
        ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
        if ext in ("txt", "md", "csv", "pdf", "docx", "pptx", "xlsx", "doc"):
            file_ext = ext
    if not file_ext:
        return {"error": f"Unsupported file type: {content_type}"}

    data = await file.read()
    size = len(data)
    sid = source_id()

    text_content = None
    file_path = None

    if file_ext in TEXT_TYPES:
        try:
            text_content = data.decode("utf-8")
        except UnicodeDecodeError:
            text_content = data.decode("latin-1")
    else:
        dir_path = os.path.join(UPLOAD_DIR, project_id, meeting_id)
        os.makedirs(dir_path, exist_ok=True)
        file_path = os.path.join(dir_path, f"{sid}.{file_ext}")
        with open(file_path, "wb") as f:
            f.write(data)

    source = Source(
        id=sid, project_id=project_id, meeting_id=meeting_id,
        name=file.filename or f"upload.{file_ext}", file_type=file_ext,
        size_bytes=size, content=text_content, file_path=file_path,
    )
    session.add(source)
    await session.commit()
    return {"id": sid, "name": source.name, "file_type": file_ext, "size_bytes": size}


@router.get("/meetings/{meeting_id}/sources")
async def list_sources(meeting_id: str, session: AsyncSession = Depends(get_session)) -> dict:
    sources = (await session.exec(select(Source).where(Source.meeting_id == meeting_id))).all()
    return {"sources": [{"id": s.id, "name": s.name, "file_type": s.file_type, "size_bytes": s.size_bytes, "has_content": s.content is not None, "created_at": s.created_at} for s in sources]}


@router.get("/sources/{sid}")
async def get_source(sid: str, session: AsyncSession = Depends(get_session)) -> dict:
    source = await session.get(Source, sid)
    if not source:
        return {"error": "not found"}
    result = {"id": source.id, "name": source.name, "file_type": source.file_type, "size_bytes": source.size_bytes, "created_at": source.created_at}
    if source.content:
        result["content"] = source.content
    elif source.file_path and os.path.exists(source.file_path):
        ext = source.file_type.lower()
        if ext == "pdf":
            try:
                import fitz
                doc = fitz.open(source.file_path)
                text = ""
                for page in doc:
                    text += page.get_text() + "\n"
                doc.close()
                result["content"] = text.strip()
            except Exception:
                result["content"] = "[PDF content - download to view]"
        else:
            result["content"] = f"[Binary file: {source.name}]"
    return result


@router.get("/sources/{sid}/download")
async def download_source(sid: str, session: AsyncSession = Depends(get_session)):
    from fastapi.responses import FileResponse, Response
    source = await session.get(Source, sid)
    if not source:
        return {"error": "not found"}
    if source.content:
        return Response(content=source.content.encode(), media_type="text/plain",
                       headers={"Content-Disposition": f"attachment; filename={source.name}"})
    if source.file_path and os.path.exists(source.file_path):
        return FileResponse(source.file_path, filename=source.name)
    return {"error": "file not found"}


@router.delete("/sources/{sid}")
async def delete_source(sid: str, session: AsyncSession = Depends(get_session)) -> dict:
    source = await session.get(Source, sid)
    if source:
        if source.file_path and os.path.exists(source.file_path):
            os.unlink(source.file_path)
        await session.delete(source)
        await session.commit()
    return {"deleted": True}
