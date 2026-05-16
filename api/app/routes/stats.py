"""Project stats endpoint."""

from fastapi import APIRouter, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.db.mongo import get_db, to_response

router = APIRouter(prefix="/projects", tags=["stats"])


@router.get("/{pid}/stats")
async def project_stats(pid: str, db: AsyncIOMotorDatabase = Depends(get_db)) -> dict:
    p = await db.projects.find_one({"_id": pid})
    if not p:
        return {"error": "not found"}

    meetings = await db.meetings.find({"project_id": pid}, {"_id": 1}).to_list(None)
    mid_list = [m["_id"] for m in meetings]

    decisions_count = (
        await db.decisions.count_documents({"meeting_id": {"$in": mid_list}}) if mid_list else 0
    )
    action_items = await db.action_items.find({"project_id": pid}).to_list(None)
    blockers_count = await db.blockers.count_documents({"project_id": pid, "status": "open"})
    topics_count = await db.topics.count_documents({"project_id": pid})
    speakers_count = await db.speakers.count_documents({"project_id": pid})
    files_count = await db.files.count_documents({"project_id": pid})
    changes_count = await db.changes.count_documents({"project_id": pid})

    return {
        "project": to_response(p),
        "counts": {
            "meetings": len(meetings),
            "decisions": decisions_count,
            "action_items": len(action_items),
            "open_action_items": len([a for a in action_items if a.get("status") == "open"]),
            "blockers": blockers_count,
            "topics": topics_count,
            "speakers": speakers_count,
            "files": files_count,
            "changes": changes_count,
        },
    }
