"""Meeting CRUD + detail routes."""

from fastapi import APIRouter, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel

from app.db.models import Meeting
from app.db.mongo import get_db, to_response, to_response_list
from app.ids import meeting_id

router = APIRouter(prefix="/meetings", tags=["meetings"])


class CreateMeetingBody(BaseModel):
    project_id: str
    title: str = ""
    type: str = "in_person"


@router.get("")
async def list_meetings(
    project_id: str | None = None,
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> list[dict]:
    query: dict = {}
    if project_id:
        query["project_id"] = project_id
    docs = await db.meetings.find(query).sort("created_at", -1).to_list(None)
    return to_response_list(docs)


@router.get("/{mid}")
async def get_meeting_detail(mid: str, db: AsyncIOMotorDatabase = Depends(get_db)) -> dict:
    m = await db.meetings.find_one({"_id": mid})
    if not m:
        return {"error": "not found"}
    segments = await db.transcript_segments.find({"meeting_id": mid}).sort("start_ms", 1).to_list(None)
    decisions = await db.decisions.find({"meeting_id": mid}).to_list(None)
    action_items = await db.action_items.find({"meeting_id": mid}).to_list(None)
    highlights = await db.highlights.find({"meeting_id": mid}).sort("start_ms", 1).to_list(None)
    return {
        "meeting": to_response(m),
        "segments": to_response_list(segments),
        "decisions": to_response_list(decisions),
        "action_items": to_response_list(action_items),
        "highlights": to_response_list(highlights),
    }


@router.get("/{mid}/segments")
async def get_segments(mid: str, db: AsyncIOMotorDatabase = Depends(get_db)) -> dict:
    docs = await db.transcript_segments.find({"meeting_id": mid}).sort("start_ms", 1).to_list(None)
    return {"segments": to_response_list(docs)}


@router.get("/{mid}/decisions")
async def get_decisions(mid: str, db: AsyncIOMotorDatabase = Depends(get_db)) -> dict:
    docs = await db.decisions.find({"meeting_id": mid}).to_list(None)
    return {"decisions": to_response_list(docs)}


@router.get("/{mid}/action-items")
async def get_action_items(mid: str, db: AsyncIOMotorDatabase = Depends(get_db)) -> dict:
    docs = await db.action_items.find({"meeting_id": mid}).to_list(None)
    return {"action_items": to_response_list(docs)}


@router.get("/{mid}/highlights")
async def get_highlights(mid: str, db: AsyncIOMotorDatabase = Depends(get_db)) -> dict:
    docs = await db.highlights.find({"meeting_id": mid}).sort("start_ms", 1).to_list(None)
    return {"highlights": to_response_list(docs)}


@router.get("/{mid}/speakers")
async def get_speakers(mid: str, db: AsyncIOMotorDatabase = Depends(get_db)) -> dict:
    m = await db.meetings.find_one({"_id": mid})
    if not m:
        return {"speakers": []}
    docs = await db.speakers.find({"project_id": m["project_id"]}).to_list(None)
    return {"speakers": to_response_list(docs)}


@router.post("", status_code=201)
async def create_meeting(
    body: CreateMeetingBody,
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict:
    m = Meeting(_id=meeting_id(), project_id=body.project_id, title=body.title or None, type=body.type)
    await db.meetings.insert_one(m.model_dump(by_alias=True))
    return {"id": m.id}


@router.delete("/{mid}")
async def delete_meeting(mid: str, db: AsyncIOMotorDatabase = Depends(get_db)) -> dict:
    await db.meetings.delete_one({"_id": mid})
    return {"deleted": True}
