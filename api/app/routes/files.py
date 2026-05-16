"""FileDoc routes — surface master documents and per-project file history."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.db.mongo import get_db, to_response

router = APIRouter(prefix="/projects", tags=["files"])


@router.get("/{pid}/master")
async def get_master_doc(
    pid: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, Any]:
    """Return the latest FileDoc with kind=master for a project."""
    doc = await db.files.find_one(
        {"project_id": pid, "kind": "master"},
        sort=[("version", -1)],
    )
    if doc is None:
        raise HTTPException(status_code=404, detail="master document not found")
    return {
        "id": str(doc.get("_id", "")),
        "title": str(doc.get("title", "Master Document")),
        "content": str(doc.get("content", "")),
        "version": int(doc.get("version", 1)),
        "created_at": str(doc.get("created_at", "")),
    }


@router.get("/{pid}/files")
async def list_project_files(
    pid: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, list[dict[str, Any]]]:
    """List all FileDocs for a project, newest first."""
    rows = (
        await db.files.find({"project_id": pid})
        .sort("created_at", -1)
        .to_list(length=None)
    )
    files: list[dict[str, Any]] = []
    for r in rows:
        mapped = to_response(r)
        if mapped is not None:
            files.append(mapped)
    return {"files": files}
