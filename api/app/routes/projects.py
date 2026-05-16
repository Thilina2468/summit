"""Project CRUD routes."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.db.engine import get_session
from app.db.models import (
    Meeting, Project, Decision, ActionItem, Blocker,
    Topic, Speaker, FileDoc, Change, TranscriptSegment,
    Highlight,
)
from app.ids import project_id

router = APIRouter(prefix="/projects", tags=["projects"])


class CreateProjectBody(BaseModel):
    name: str
    category: str = "other"
    description: str = ""


@router.get("")
async def list_projects(
    category: str | None = None,
    session: AsyncSession = Depends(get_session),
) -> list[dict]:
    stmt = select(Project)
    if category and category != "all":
        stmt = stmt.where(Project.category == category)
    projects = (await session.exec(stmt)).all()

    result = []
    for p in projects:
        count_stmt = select(Meeting).where(Meeting.project_id == p.id)
        meetings = (await session.exec(count_stmt)).all()
        result.append(
            {
                **p.model_dump(),
                "meeting_count": len(meetings),
            }
        )
    return result


@router.get("/{pid}")
async def get_project(pid: str, session: AsyncSession = Depends(get_session)) -> dict | None:
    p = await session.get(Project, pid)
    return p.model_dump() if p else None


@router.post("", status_code=201)
async def create_project(body: CreateProjectBody, session: AsyncSession = Depends(get_session)) -> dict:
    p = Project(id=project_id(), name=body.name, category=body.category, description=body.description)
    session.add(p)
    await session.commit()
    return {"id": p.id}


class UpdateProjectBody(BaseModel):
    name: str | None = None
    category: str | None = None
    description: str | None = None


@router.patch("/{pid}")
async def update_project(pid: str, body: UpdateProjectBody, session: AsyncSession = Depends(get_session)) -> dict:
    p = await session.get(Project, pid)
    if not p:
        return {"error": "not found"}
    if body.name is not None:
        p.name = body.name
    if body.category is not None:
        p.category = body.category
    if body.description is not None:
        p.description = body.description
    session.add(p)
    await session.commit()
    return p.model_dump()


@router.delete("/{pid}")
async def delete_project(pid: str, session: AsyncSession = Depends(get_session)) -> dict:
    p = await session.get(Project, pid)
    if p:
        await session.delete(p)
        await session.commit()
    return {"deleted": True}


@router.get("/{pid}/stats")
async def project_stats(pid: str, session: AsyncSession = Depends(get_session)) -> dict:
    """Get counts for all entity types in a project."""
    meetings = (await session.exec(select(Meeting).where(Meeting.project_id == pid))).all()
    mids = [m.id for m in meetings]
    if not mids:
        return {"meetings": 0, "segments": 0, "decisions": 0, "action_items": 0, "highlights": 0, "blockers": 0, "topics": 0, "speakers": 0, "files": 0, "changes": 0}

    segments = (await session.exec(select(TranscriptSegment).where(TranscriptSegment.meeting_id.in_(mids)))).all()
    decisions = (await session.exec(select(Decision).where(Decision.meeting_id.in_(mids)))).all()
    actions = (await session.exec(select(ActionItem).where(ActionItem.project_id == pid))).all()
    highlights = (await session.exec(select(Highlight).where(Highlight.meeting_id.in_(mids)))).all()
    blockers = (await session.exec(select(Blocker).where(Blocker.project_id == pid))).all()
    topics = (await session.exec(select(Topic).where(Topic.project_id == pid))).all()
    speakers = (await session.exec(select(Speaker).where(Speaker.project_id == pid))).all()
    files = (await session.exec(select(FileDoc).where(FileDoc.project_id == pid))).all()
    changes = (await session.exec(select(Change).where(Change.project_id == pid))).all()

    return {
        "meetings": len(meetings),
        "segments": len(segments),
        "decisions": len(decisions),
        "action_items": len(actions),
        "open_actions": len([a for a in actions if a.status in ("open", "in_progress")]),
        "highlights": len(highlights),
        "blockers": len(blockers),
        "open_blockers": len([b for b in blockers if b.status == "open"]),
        "topics": len(topics),
        "speakers": len(speakers),
        "files": len(files),
        "changes": len(changes),
    }


@router.get("/{pid}/master")
async def project_master(pid: str, session: AsyncSession = Depends(get_session)) -> dict:
    """Get the latest master document for a project."""
    master = (await session.exec(
        select(FileDoc).where(FileDoc.project_id == pid, FileDoc.kind == "master")
        .order_by(FileDoc.version.desc()).limit(1)
    )).first()
    if not master:
        return {"content": "", "version": 0}
    return master.model_dump()


@router.get("/{pid}/files")
async def project_files(pid: str, session: AsyncSession = Depends(get_session)) -> list[dict]:
    """Get all generated files for a project."""
    files = (await session.exec(select(FileDoc).where(FileDoc.project_id == pid))).all()
    return [f.model_dump() for f in files]
