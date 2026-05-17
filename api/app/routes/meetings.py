"""Meeting CRUD + detail routes."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.db.engine import get_session
from app.db.models import ActionItem, Decision, Highlight, Meeting, Speaker, TranscriptSegment
from app.ids import meeting_id

router = APIRouter(prefix="/meetings", tags=["meetings"])


class CreateMeetingBody(BaseModel):
    project_id: str
    title: str = ""
    description: str | None = None
    type: str = "in_person"


@router.get("")
async def list_meetings(
    project_id: str | None = None,
    session: AsyncSession = Depends(get_session),
) -> list[dict]:
    stmt = select(Meeting).order_by(Meeting.created_at.desc())  # type: ignore[union-attr]
    if project_id:
        stmt = stmt.where(Meeting.project_id == project_id)
    meetings = (await session.exec(stmt)).all()
    return [m.model_dump() for m in meetings]


@router.get("/{mid}")
async def get_meeting_detail(mid: str, session: AsyncSession = Depends(get_session)) -> dict:
    m = await session.get(Meeting, mid)
    if not m:
        return {"error": "not found"}

    segments = (
        await session.exec(
            select(TranscriptSegment).where(TranscriptSegment.meeting_id == mid).order_by(TranscriptSegment.start_ms)
        )
    ).all()
    decisions = (await session.exec(select(Decision).where(Decision.meeting_id == mid))).all()
    action_items = (await session.exec(select(ActionItem).where(ActionItem.meeting_id == mid))).all()
    highlights = (
        await session.exec(select(Highlight).where(Highlight.meeting_id == mid).order_by(Highlight.start_ms))
    ).all()

    return {
        "meeting": m.model_dump(),
        "segments": [s.model_dump() for s in segments],
        "decisions": [d.model_dump() for d in decisions],
        "action_items": [a.model_dump() for a in action_items],
        "highlights": [h.model_dump() for h in highlights],
    }


@router.get("/{mid}/segments")
async def get_segments(mid: str, session: AsyncSession = Depends(get_session)) -> dict:
    segs = (
        await session.exec(
            select(TranscriptSegment).where(TranscriptSegment.meeting_id == mid).order_by(TranscriptSegment.start_ms)
        )
    ).all()
    return {"segments": [s.model_dump() for s in segs]}


@router.get("/{mid}/decisions")
async def get_decisions(mid: str, session: AsyncSession = Depends(get_session)) -> dict:
    decs = (await session.exec(select(Decision).where(Decision.meeting_id == mid))).all()
    return {"decisions": [d.model_dump() for d in decs]}


@router.get("/{mid}/action-items")
async def get_action_items(mid: str, session: AsyncSession = Depends(get_session)) -> dict:
    items = (await session.exec(select(ActionItem).where(ActionItem.meeting_id == mid))).all()
    return {"action_items": [a.model_dump() for a in items]}


@router.get("/{mid}/highlights")
async def get_highlights(mid: str, session: AsyncSession = Depends(get_session)) -> dict:
    hls = (await session.exec(select(Highlight).where(Highlight.meeting_id == mid).order_by(Highlight.start_ms))).all()
    return {"highlights": [h.model_dump() for h in hls]}


@router.get("/{mid}/speakers")
async def get_speakers(mid: str, session: AsyncSession = Depends(get_session)) -> dict:
    m = await session.get(Meeting, mid)
    if not m:
        return {"speakers": []}
    spks = (await session.exec(select(Speaker).where(Speaker.project_id == m.project_id))).all()
    return {"speakers": [s.model_dump() for s in spks]}


@router.post("", status_code=201)
async def create_meeting(body: CreateMeetingBody, session: AsyncSession = Depends(get_session)) -> dict:
    m = Meeting(
        id=meeting_id(),
        project_id=body.project_id,
        title=body.title,
        description=body.description,
        type=body.type,
    )
    session.add(m)
    await session.commit()
    return {"id": m.id}


class UpdateMeetingBody(BaseModel):
    title: str | None = None
    description: str | None = None
    type: str | None = None


@router.patch("/{mid}")
async def update_meeting(mid: str, body: UpdateMeetingBody, session: AsyncSession = Depends(get_session)) -> dict:
    m = await session.get(Meeting, mid)
    if not m:
        return {"error": "not found"}
    if body.title is not None:
        m.title = body.title
    if body.description is not None:
        m.description = body.description
    if body.type is not None:
        m.type = body.type
    session.add(m)
    await session.commit()
    return {"id": m.id, "title": m.title, "description": m.description, "type": m.type}


@router.delete("/{mid}")
async def delete_meeting(mid: str, session: AsyncSession = Depends(get_session)) -> dict:
    m = await session.get(Meeting, mid)
    if m:
        await session.delete(m)
        await session.commit()
    return {"deleted": True}
