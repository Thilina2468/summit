"""Per-kind Studio generators — one endpoint per NotebookLM tile.

Each call fetches the meeting + its transcript segments, runs the relevant
provider method (or a templated `chat_stream` for free-form docs), and
inserts a new `FileDoc` version. Returns the rendered markdown for display.
"""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.ai import get_ai_provider
from app.ai.provider import (
    ExtractedActionItem,
    ExtractedDecision,
    TranscriptSegment,
)
from app.db.models import FileDoc
from app.db.mongo import get_db
from app.ids import file_id

router = APIRouter(tags=["generate"])

GenerateKind = Literal[
    "summary",
    "action_items",
    "decision_log",
    "follow_up_email",
    "requirements_doc",
    "briefing_doc",
]

# Map kind → (FileDoc.kind, human-readable title suffix)
_KIND_META: dict[str, tuple[str, str]] = {
    "summary": ("summary", "Summary"),
    "action_items": ("actions", "Action Items"),
    "decision_log": ("decisions", "Decision Log"),
    "follow_up_email": ("follow_up_email", "Follow-up Email"),
    "requirements_doc": ("requirements", "Requirements Document"),
    "briefing_doc": ("briefing", "Briefing Document"),
}

_MAX_TRANSCRIPT_CHARS = 50_000


def _load_segments(rows: list[dict]) -> list[TranscriptSegment]:
    """Convert Mongo transcript_segments rows to provider TranscriptSegment dataclasses."""
    out: list[TranscriptSegment] = []
    for r in rows:
        out.append(
            TranscriptSegment(
                id=str(r.get("_id", "")),
                start_ms=int(r.get("start_ms", 0)),
                end_ms=int(r.get("end_ms", 0)),
                speaker=str(r.get("speaker", "")),
                text=str(r.get("text", "")),
                confidence=float(r.get("confidence", 0.9) or 0.9),
            )
        )
    return out


def _format_actions(items: list[ExtractedActionItem]) -> str:
    if not items:
        return "_No action items were identified in this meeting._"
    lines: list[str] = ["# Action Items", ""]
    for i, a in enumerate(items, start=1):
        owner = f" — **Owner:** {a.owner_speaker}" if a.owner_speaker else ""
        due = f" — **Due:** {a.due_date}" if a.due_date else ""
        priority = f" — **Priority:** {a.priority}" if a.priority else ""
        lines.append(f"{i}. {a.title}{owner}{due}{priority}")
        if a.evidence_quote:
            lines.append(f"   > {a.evidence_quote}")
    return "\n".join(lines)


def _format_decisions(items: list[ExtractedDecision]) -> str:
    if not items:
        return "_No decisions were recorded in this meeting._"
    lines: list[str] = ["# Decision Log", ""]
    for i, d in enumerate(items, start=1):
        lines.append(f"{i}. **{d.statement}**")
        if d.rationale:
            lines.append(f"   - Rationale: {d.rationale}")
        if d.dissenters:
            lines.append(f"   - Dissenters: {', '.join(d.dissenters)}")
    return "\n".join(lines)


def _build_transcript_text(segments: list[TranscriptSegment]) -> str:
    parts: list[str] = []
    for s in segments:
        parts.append(f"[{s.start_ms}ms] {s.speaker}: {s.text}")
    full = "\n".join(parts)
    if len(full) > _MAX_TRANSCRIPT_CHARS:
        return full[:_MAX_TRANSCRIPT_CHARS] + "\n…[truncated]"
    return full


def _unique_speakers(segments: list[TranscriptSegment]) -> list[str]:
    seen: dict[str, None] = {}
    for s in segments:
        if s.speaker and s.speaker not in seen:
            seen[s.speaker] = None
    return list(seen.keys())


def _freeform_prompt(
    kind: str, title: str, speakers: list[str], transcript: str
) -> tuple[str, str]:
    """Return (system, user) prompt pair for free-form generators."""
    speaker_line = ", ".join(speakers) if speakers else "Unknown"
    base_ctx = (
        f"Meeting title: {title}\n"
        f"Speakers: {speaker_line}\n\n"
        f"Transcript:\n{transcript}"
    )

    if kind == "follow_up_email":
        system = (
            "You are an executive assistant who writes concise, professional "
            "recap emails after meetings. Output plain markdown — no preamble."
        )
        user = (
            "Write a professional follow-up recap email summarizing the meeting "
            "below. Address it to the attendees, recap key discussion points, "
            "list decisions made, enumerate action items with owners, and close "
            "with next steps. Keep it crisp.\n\n"
            f"{base_ctx}"
        )
        return system, user

    if kind == "requirements_doc":
        system = (
            "You are a senior product engineer who extracts requirements from "
            "stakeholder discussions. Output structured markdown only."
        )
        user = (
            "Derive a requirements document from the meeting below. Include:\n"
            "- # Overview\n"
            "- ## Functional Requirements (numbered, testable)\n"
            "- ## Non-Functional Requirements (performance, security, UX, "
            "reliability, compliance)\n"
            "- ## Open Questions\n"
            "Only include items grounded in the transcript.\n\n"
            f"{base_ctx}"
        )
        return system, user

    # briefing_doc
    system = (
        "You write one-page briefings for executives who missed the meeting. "
        "Output markdown only — terse, scannable, no fluff."
    )
    user = (
        "Write a one-page briefing for a colleague who could not attend. "
        "Structure:\n"
        "- # Briefing: <topic>\n"
        "- ## What happened (3-5 bullets)\n"
        "- ## Decisions\n"
        "- ## Action items & owners\n"
        "- ## Risks / open threads\n"
        "- ## What you need to do\n\n"
        f"{base_ctx}"
    )
    return system, user


async def _stream_to_string(
    messages: list[dict[str, str]], context: list[str]
) -> str:
    provider = get_ai_provider()
    chunks: list[str] = []
    async for chunk in provider.chat_stream(messages, context):
        chunks.append(chunk)
    return "".join(chunks).strip()


async def _next_version(
    db: AsyncIOMotorDatabase, project_id: str, meeting_id: str, kind: str
) -> int:
    last = await db.files.find_one(
        {"project_id": project_id, "meeting_id": meeting_id, "kind": kind},
        sort=[("version", -1)],
    )
    if not last:
        return 1
    return int(last.get("version", 1)) + 1


@router.post("/meetings/{mid}/generate/{kind}")
async def generate(
    mid: str,
    kind: GenerateKind,
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, str | int]:
    if kind not in _KIND_META:
        raise HTTPException(status_code=400, detail=f"unknown kind: {kind}")

    meeting = await db.meetings.find_one({"_id": mid})
    if not meeting:
        raise HTTPException(status_code=404, detail="meeting not found")

    rows = (
        await db.transcript_segments.find({"meeting_id": mid})
        .sort("start_ms", 1)
        .to_list(length=None)
    )
    segments = _load_segments(rows)
    if not segments:
        raise HTTPException(status_code=400, detail="no transcript yet")

    provider = get_ai_provider()
    file_kind, pretty = _KIND_META[kind]
    meeting_title = str(meeting.get("title") or "Meeting")
    speakers = _unique_speakers(segments)

    content: str
    if kind == "summary":
        content = await provider.summarize(segments, "detailed")
    elif kind == "action_items":
        actions = await provider.extract_action_items(segments, speakers)
        content = _format_actions(actions)
    elif kind == "decision_log":
        decisions = await provider.extract_decisions(segments)
        content = _format_decisions(decisions)
    else:
        # follow_up_email / requirements_doc / briefing_doc
        transcript_text = _build_transcript_text(segments)
        system_prompt, user_prompt = _freeform_prompt(
            kind, meeting_title, speakers, transcript_text
        )
        messages: list[dict[str, str]] = [{"role": "user", "content": user_prompt}]
        # Use the system prompt as the only context entry — chat_stream
        # injects context into its own system message.
        content = await _stream_to_string(messages, [system_prompt])
        if not content:
            content = f"_{pretty} unavailable (AI response empty)._"

    project_id = str(meeting["project_id"])
    version = await _next_version(db, project_id, mid, file_kind)
    fid = file_id()
    doc = FileDoc(
        _id=fid,
        project_id=project_id,
        meeting_id=mid,
        kind=file_kind,
        title=f"{meeting_title} — {pretty}",
        content=content,
        version=version,
    ).model_dump(by_alias=True)
    await db.files.insert_one(doc)

    return {
        "id": fid,
        "kind": file_kind,
        "version": version,
        "content": content,
    }
