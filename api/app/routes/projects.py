"""Project CRUD routes."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.db.engine import get_session
from app.db.models import Meeting, Project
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


@router.delete("/{pid}")
async def delete_project(pid: str, session: AsyncSession = Depends(get_session)) -> dict:
    p = await session.get(Project, pid)
    if p:
        await session.delete(p)
        await session.commit()
    return {"deleted": True}
