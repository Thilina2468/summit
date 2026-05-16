"""Folder CRUD routes — nested folders for organising projects."""

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel

from app.db.models import Folder
from app.db.mongo import get_db, to_response, to_response_list
from app.ids import folder_id

router = APIRouter(prefix="/folders", tags=["folders"])


class CreateFolderBody(BaseModel):
    name: str
    parent_id: str | None = None


class UpdateFolderBody(BaseModel):
    name: str | None = None
    parent_id: str | None = None


async def _would_create_cycle(
    db: AsyncIOMotorDatabase, fid: str, new_parent_id: str | None
) -> bool:
    """Walk up the parent chain from `new_parent_id`. If we hit `fid`, cycle."""
    cursor: str | None = new_parent_id
    visited: set[str] = set()
    while cursor is not None:
        if cursor == fid:
            return True
        if cursor in visited:
            # Defensive: pre-existing cycle in data — treat as unsafe.
            return True
        visited.add(cursor)
        parent = await db.folders.find_one({"_id": cursor}, {"parent_id": 1})
        if parent is None:
            return False
        cursor = parent.get("parent_id")
    return False


@router.get("")
async def list_folders(
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> list[dict[str, Any]]:
    folders = await db.folders.find({}).sort("name", 1).to_list(None)
    return to_response_list(folders)


@router.post("", status_code=201)
async def create_folder(
    body: CreateFolderBody,
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, str]:
    if body.parent_id is not None:
        parent = await db.folders.find_one({"_id": body.parent_id}, {"_id": 1})
        if parent is None:
            raise HTTPException(status_code=400, detail="parent_id does not exist")
    f = Folder(_id=folder_id(), name=body.name, parent_id=body.parent_id)
    await db.folders.insert_one(f.model_dump(by_alias=True))
    return {"id": f.id}


@router.patch("/{fid}")
async def update_folder(
    fid: str,
    body: UpdateFolderBody,
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, Any] | None:
    existing = await db.folders.find_one({"_id": fid})
    if existing is None:
        raise HTTPException(status_code=404, detail="folder not found")

    updates: dict[str, Any] = {}
    payload = body.model_dump(exclude_unset=True)

    if "name" in payload:
        updates["name"] = payload["name"]

    if "parent_id" in payload:
        new_parent = payload["parent_id"]
        if new_parent is not None:
            if new_parent == fid:
                raise HTTPException(
                    status_code=400, detail="folder cannot be its own parent"
                )
            parent = await db.folders.find_one({"_id": new_parent}, {"_id": 1})
            if parent is None:
                raise HTTPException(
                    status_code=400, detail="parent_id does not exist"
                )
            if await _would_create_cycle(db, fid, new_parent):
                raise HTTPException(
                    status_code=400, detail="cycle detected in folder hierarchy"
                )
        updates["parent_id"] = new_parent

    if updates:
        await db.folders.update_one({"_id": fid}, {"$set": updates})

    updated = await db.folders.find_one({"_id": fid})
    return to_response(updated)


@router.delete("/{fid}")
async def delete_folder(
    fid: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, bool]:
    # Promote any direct children to top-level.
    await db.folders.update_many({"parent_id": fid}, {"$set": {"parent_id": None}})
    # Detach any projects pointing at this folder.
    await db.projects.update_many({"folder_id": fid}, {"$set": {"folder_id": None}})
    await db.folders.delete_one({"_id": fid})
    return {"deleted": True}
