"""Async MongoDB client (Motor) — connection lifecycle, indexes, dependency."""

from typing import Any

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from app.config import get_settings

_client: AsyncIOMotorClient | None = None
_db: AsyncIOMotorDatabase | None = None


async def connect() -> None:
    """Open the Mongo connection and ensure indexes for hot query paths."""
    global _client, _db
    settings = get_settings()
    _client = AsyncIOMotorClient(settings.mongo_url, tz_aware=False)
    db = _client.get_default_database()

    await db.meetings.create_index("project_id")
    await db.meetings.create_index([("created_at", -1)])
    await db.transcript_segments.create_index([("meeting_id", 1), ("start_ms", 1)])
    await db.decisions.create_index("meeting_id")
    await db.action_items.create_index([("project_id", 1), ("status", 1)])
    await db.action_items.create_index("meeting_id")
    await db.highlights.create_index([("meeting_id", 1), ("start_ms", 1)])
    await db.speakers.create_index("project_id")
    await db.files.create_index([("project_id", 1), ("kind", 1), ("version", -1)])
    await db.topics.create_index("project_id")
    await db.meeting_topics.create_index([("meeting_id", 1), ("topic_id", 1)], unique=True)
    await db.blockers.create_index([("project_id", 1), ("status", 1)])
    await db.changes.create_index("project_id")
    await db.conversations.create_index("project_id")
    await db.messages.create_index([("conversation_id", 1), ("created_at", 1)])
    await db.folders.create_index("parent_id")
    await db.projects.create_index("folder_id")

    _db = db


async def disconnect() -> None:
    global _client, _db
    if _client is not None:
        _client.close()
    _client = None
    _db = None


def get_db() -> AsyncIOMotorDatabase:
    if _db is None:
        raise RuntimeError("Mongo not connected. Did the lifespan hook run?")
    return _db


def to_response(doc: dict[str, Any] | None) -> dict[str, Any] | None:
    """Rename Mongo `_id` to `id` for API responses."""
    if doc is None:
        return None
    out = dict(doc)
    if "_id" in out:
        out["id"] = out.pop("_id")
    return out


def to_response_list(docs: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [to_response(d) for d in docs]  # type: ignore[misc]
