"""Analyze sources — read file content + send to Groq for insights."""

import json
import os
import re
import time

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession
from sse_starlette.sse import EventSourceResponse

from app.ai import get_ai_provider
from app.db.engine import get_session
from app.db.models import Source, TranscriptSegment, Meeting, FileDoc

router = APIRouter(tags=["analyze"])


def extract_text_from_pdf(file_path: str) -> str:
    try:
        import fitz
        doc = fitz.open(file_path)
        text = ""
        for page in doc:
            text += page.get_text() + "\n"
        doc.close()
        return text.strip()
    except Exception as e:
        return f"[PDF extraction failed: {e}]"


def extract_text_from_file(source: Source) -> str:
    if source.content:
        return source.content
    if not source.file_path:
        return f"[No file path: {source.name}]"
    # Resolve path relative to api/ working directory
    fpath = source.file_path
    if not os.path.isabs(fpath):
        # Try from api/ dir and from project root
        candidates = [fpath, os.path.join("api", fpath)]
        fpath = next((p for p in candidates if os.path.exists(p)), fpath)
    if not os.path.exists(fpath):
        return f"[File not found: {source.name} at {fpath}]"
    ext = source.file_type.lower()
    if ext == "pdf":
        return extract_text_from_pdf(fpath)
    if ext in ("txt", "md", "csv"):
        try:
            with open(fpath, "r", encoding="utf-8") as f:
                return f.read()
        except Exception:
            with open(fpath, "r", encoding="latin-1") as f:
                return f.read()
    return f"[Binary file: {source.name} ({ext})]"


class AnalyzeRequest(BaseModel):
    source_ids: list[str]
    question: str
    project_id: str | None = None
    meeting_id: str | None = None


@router.post("/sources/analyze")
async def analyze_sources(body: AnalyzeRequest, session: AsyncSession = Depends(get_session)):
    provider = get_ai_provider()
    t0 = time.time()
    context_parts: list[str] = []

    for sid in body.source_ids:
        source = await session.get(Source, sid)
        if not source:
            continue
        text = extract_text_from_file(source)
        if text and not text.startswith("["):
            if len(text) > 8000:
                text = text[:8000] + f"\n... [truncated, {len(text)} total chars]"
            context_parts.append(f"[Source: {source.name} ({source.file_type.upper()}, {source.size_bytes} bytes)]\n{text}")

    if body.meeting_id:
        segments = (await session.exec(select(TranscriptSegment).where(TranscriptSegment.meeting_id == body.meeting_id).order_by(TranscriptSegment.start_ms))).all()
        if segments:
            transcript_text = "\n".join(f"[{s.speaker} @{s.start_ms // 1000}s] {s.text}" for s in segments[:20])
            context_parts.append(f"[Meeting Transcript]\n{transcript_text}")

    if body.project_id:
        master = (await session.exec(select(FileDoc).where(FileDoc.project_id == body.project_id, FileDoc.kind == "master").order_by(FileDoc.version.desc()).limit(1))).first()
        if master:
            context_parts.append(f"[Master Document]\n{master.content}")

    if not context_parts:
        async def empty_stream():
            yield {"data": json.dumps({"type": "answer", "text": "No readable content found in the selected sources."})}
            yield {"data": json.dumps({"type": "done"})}
        return EventSourceResponse(empty_stream())

    system_prompt = (
        "You are Summit, an AI meeting intelligence assistant. "
        "The user has selected specific source documents. Analyze them thoroughly and answer the question. "
        "Reference the source document name when citing information (e.g. 'According to the Pricing Analysis...'). "
        "Do NOT use [seg:id] or [seg:1] style citation tags. Use natural language references instead. "
        "Be detailed and insightful - pull out key facts, decisions, numbers, and action items from the sources."
    )

    async def event_stream():
        full = ""
        async for chunk in provider.chat_stream([{"role": "system", "content": system_prompt}, {"role": "user", "content": body.question}], context_parts):
            # Strip [seg:...] tags that slip through
            cleaned = re.sub(r"\[seg:\w*\]", "", chunk)
            if cleaned:
                full += cleaned
                yield {"data": json.dumps({"type": "answer", "text": cleaned})}
        yield {"data": json.dumps({"type": "done"})}

    return EventSourceResponse(event_stream())
