"""Project stats endpoint."""

from fastapi import APIRouter, Depends
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.db.engine import get_session
from app.db.models import (
    ActionItem,
    Blocker,
    Change,
    Decision,
    FileDoc,
    Meeting,
    Project,
    Speaker,
    Topic,
)

router = APIRouter(prefix="/projects", tags=["stats"])


@router.get("/{pid}/stats")
async def project_stats(pid: str, session: AsyncSession = Depends(get_session)) -> dict:
    p = await session.get(Project, pid)
    if not p:
        return {"error": "not found"}

    meetings = (await session.exec(select(Meeting).where(Meeting.project_id == pid))).all()
    mid_list = [m.id for m in meetings]

    decisions = (
        (await session.exec(select(Decision).where(Decision.meeting_id.in_(mid_list)))).all() if mid_list else []
    )  # type: ignore[union-attr]
    action_items = (await session.exec(select(ActionItem).where(ActionItem.project_id == pid))).all()
    blockers = (await session.exec(select(Blocker).where(Blocker.project_id == pid, Blocker.status == "open"))).all()
    topics = (await session.exec(select(Topic).where(Topic.project_id == pid))).all()
    speakers = (await session.exec(select(Speaker).where(Speaker.project_id == pid))).all()
    files = (await session.exec(select(FileDoc).where(FileDoc.project_id == pid))).all()
    changes = (await session.exec(select(Change).where(Change.project_id == pid))).all()

    return {
        "project": p.model_dump(),
        "counts": {
            "meetings": len(meetings),
            "decisions": len(decisions),
            "action_items": len(action_items),
            "open_action_items": len([a for a in action_items if a.status == "open"]),
            "blockers": len(blockers),
            "topics": len(topics),
            "speakers": len(speakers),
            "files": len(files),
            "changes": len(changes),
        },
    }
