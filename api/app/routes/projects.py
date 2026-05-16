"""Project CRUD routes."""

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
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
    folder_id: str | None = None


class UpdateProjectBody(BaseModel):
    name: str | None = None
    category: str | None = None
    description: str | None = None
    folder_id: str | None = None


@router.get("")
async def list_projects(
    category: str | None = None,
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> list[dict[str, Any]]:
    query: dict[str, Any] = {}
    if category and category != "all":
        query["category"] = category
    projects = await db.projects.find(query).to_list(None)
    result: list[dict[str, Any]] = []
    for p in projects:
        count = await db.meetings.count_documents({"project_id": p["_id"]})
        out = to_response(p) or {}
        out["meeting_count"] = count
        result.append(out)
    return result


@router.get("/{pid}")
async def get_project(
    pid: str, db: AsyncIOMotorDatabase = Depends(get_db)
) -> dict[str, Any] | None:
    p = await db.projects.find_one({"_id": pid})
    return to_response(p)


@router.post("", status_code=201)
async def create_project(
    body: CreateProjectBody,
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, str]:
    if body.folder_id is not None:
        folder = await db.folders.find_one({"_id": body.folder_id}, {"_id": 1})
        if folder is None:
            raise HTTPException(status_code=400, detail="folder_id does not exist")
    p = Project(
        _id=project_id(),
        name=body.name,
        category=body.category,
        description=body.description,
        folder_id=body.folder_id,
    )
    await db.projects.insert_one(p.model_dump(by_alias=True))
    return {"id": p.id}


@router.patch("/{pid}")
async def update_project(
    pid: str,
    body: UpdateProjectBody,
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, Any] | None:
    existing = await db.projects.find_one({"_id": pid})
    if existing is None:
        raise HTTPException(status_code=404, detail="project not found")

    payload = body.model_dump(exclude_unset=True)
    updates: dict[str, Any] = {}

    if "name" in payload:
        updates["name"] = payload["name"]
    if "category" in payload:
        updates["category"] = payload["category"]
    if "description" in payload:
        updates["description"] = payload["description"]
    if "folder_id" in payload:
        new_folder = payload["folder_id"]
        if new_folder is not None:
            folder = await db.folders.find_one({"_id": new_folder}, {"_id": 1})
            if folder is None:
                raise HTTPException(
                    status_code=400, detail="folder_id does not exist"
                )
        updates["folder_id"] = new_folder

    if updates:
        await db.projects.update_one({"_id": pid}, {"$set": updates})

    updated = await db.projects.find_one({"_id": pid})
    return to_response(updated)


@router.delete("/{pid}")
async def delete_project(
    pid: str, db: AsyncIOMotorDatabase = Depends(get_db)
) -> dict[str, bool]:
    await db.projects.delete_one({"_id": pid})
    return {"deleted": True}
