"""Project CRUD routes."""

from fastapi import APIRouter, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel

from app.db.models import Project
from app.db.mongo import get_db, to_response
from app.ids import project_id

router = APIRouter(prefix="/projects", tags=["projects"])


class CreateProjectBody(BaseModel):
    name: str
    category: str = "other"
    description: str = ""


@router.get("")
async def list_projects(
    category: str | None = None,
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> list[dict]:
    query: dict = {}
    if category and category != "all":
        query["category"] = category
    projects = await db.projects.find(query).to_list(None)
    result = []
    for p in projects:
        count = await db.meetings.count_documents({"project_id": p["_id"]})
        out = to_response(p) or {}
        out["meeting_count"] = count
        result.append(out)
    return result


@router.get("/{pid}")
async def get_project(pid: str, db: AsyncIOMotorDatabase = Depends(get_db)) -> dict | None:
    p = await db.projects.find_one({"_id": pid})
    return to_response(p)


@router.post("", status_code=201)
async def create_project(
    body: CreateProjectBody,
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict:
    p = Project(id=project_id(), name=body.name, category=body.category, description=body.description)
    await db.projects.insert_one(p.model_dump(by_alias=True))
    return {"id": p.id}


@router.delete("/{pid}")
async def delete_project(pid: str, db: AsyncIOMotorDatabase = Depends(get_db)) -> dict:
    await db.projects.delete_one({"_id": pid})
    return {"deleted": True}
