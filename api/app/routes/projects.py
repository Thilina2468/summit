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


@router.get("/{pid}/action-items")
async def project_action_items(
    pid: str,
    include_done: bool = False,
    session: AsyncSession = Depends(get_session),
) -> dict:
    """All action items across the project, joined with their source meeting title."""
    stmt = select(ActionItem).where(ActionItem.project_id == pid)
    if not include_done:
        stmt = stmt.where(ActionItem.status != "done").where(ActionItem.status != "cancelled")
    items = (await session.exec(stmt.order_by(ActionItem.created_at.desc()))).all()

    mtg_titles: dict[str, str] = {}
    if items:
        mids = list({i.meeting_id for i in items if i.meeting_id})
        meetings = (await session.exec(select(Meeting).where(Meeting.id.in_(mids)))).all()
        mtg_titles = {m.id: (m.title or "Untitled") for m in meetings}

    return {
        "items": [
            {
                **i.model_dump(),
                "meeting_title": mtg_titles.get(i.meeting_id or "", ""),
            }
            for i in items
        ]
    }


class UpdateActionItemBody(BaseModel):
    status: str | None = None
    title: str | None = None


@router.patch("/action-items/{aid}")
async def update_action_item(aid: str, body: UpdateActionItemBody, session: AsyncSession = Depends(get_session)) -> dict:
    a = await session.get(ActionItem, aid)
    if not a:
        return {"error": "not found"}
    if body.status is not None:
        a.status = body.status
    if body.title is not None:
        a.title = body.title
    session.add(a)
    await session.commit()
    return a.model_dump()


@router.get("/{pid}/brief")
async def project_brief(
    pid: str,
    refresh: bool = False,
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Return cached brief or generate fresh. AI brief synthesises recent meetings."""
    from datetime import datetime

    p = await session.get(Project, pid)
    if not p:
        return {"error": "not found"}

    # Pull last 5 meetings' material for context
    meetings = (
        await session.exec(
            select(Meeting)
            .where(Meeting.project_id == pid)
            .order_by(Meeting.created_at.desc())
            .limit(5)
        )
    ).all()

    # Cache hit: if not forced and there's a cached brief newer than the latest meeting, return it
    if not refresh and p.brief_text and p.brief_generated_at:
        latest_mtg = meetings[0].created_at if meetings else None
        if not latest_mtg or p.brief_generated_at >= latest_mtg:
            return {"brief": p.brief_text, "generated_at": p.brief_generated_at, "cached": True}

    if not meetings:
        return {"brief": "", "generated_at": None, "cached": False}

    # Gather material across meetings: titles + descriptions + decisions + action items
    mids = [m.id for m in meetings]
    decisions = (await session.exec(select(Decision).where(Decision.meeting_id.in_(mids)))).all()
    actions = (await session.exec(select(ActionItem).where(ActionItem.project_id == pid))).all()
    open_actions = [a for a in actions if a.status in ("open", "in_progress")]

    parts: list[str] = []
    parts.append(f"Project: {p.name}")
    if p.description:
        parts.append(f"Project description: {p.description}")
    parts.append(f"Total meetings: {len(meetings)}")
    parts.append("\nRecent meetings:")
    for m in meetings:
        line = f"- {m.title or 'Untitled'} ({m.created_at[:10]})"
        if m.description:
            line += f": {m.description}"
        parts.append(line)
    if decisions:
        parts.append("\nRecent decisions:")
        for d in decisions[:8]:
            parts.append(f"- {d.statement}")
    if open_actions:
        parts.append("\nOpen action items:")
        for a in open_actions[:8]:
            owner = f" [{a.owner_speaker}]" if a.owner_speaker else ""
            parts.append(f"- {a.title}{owner}")

    context = "\n".join(parts)

    prompt = (
        "You are an executive assistant. Write a 3-4 sentence project brief "
        "summarising what this project is about, what's happened in recent meetings, "
        "and what's currently outstanding. Be concrete, factual, and concise. "
        "Use plain prose — no bullets, no headings.\n\n"
        f"Context:\n{context}\n\nBrief:"
    )

    try:
        from app.ai.provider import get_ai_provider
        provider = get_ai_provider()
        chunks: list[str] = []
        async for chunk in provider.chat_stream([{"role": "user", "content": prompt}], context=[]):
            chunks.append(chunk)
        brief = "".join(chunks).strip()
    except Exception as e:
        return {"brief": "", "generated_at": None, "cached": False, "error": str(e)}

    if not brief:
        return {"brief": "", "generated_at": None, "cached": False}

    p.brief_text = brief
    p.brief_generated_at = datetime.now().isoformat()
    session.add(p)
    await session.commit()

    return {"brief": brief, "generated_at": p.brief_generated_at, "cached": False}
