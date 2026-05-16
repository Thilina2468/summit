"""End-to-end meeting finalize pipeline — heavy, hits Groq end-to-end."""

from __future__ import annotations

from typing import Any

import httpx
import pytest
from motor.motor_asyncio import AsyncIOMotorDatabase


@pytest.mark.slow
@pytest.mark.requires_groq
@pytest.mark.asyncio
async def test_finalize_returns_success_or_graceful_error(
    client: httpx.AsyncClient,
    db: AsyncIOMotorDatabase,
    fresh_meeting: dict[str, Any],
) -> None:
    """Run the full finalize pipeline against a meeting with seeded segments.

    The endpoint catches its own exceptions and returns either:
      - `{"success": True, "meeting_id": <mid>, "duration_ms": <int>}` on success
      - `{"error": "<message>"}` on failure (e.g. Groq unavailable)

    We accept either shape — both are "graceful". A non-200 status would be a
    real bug.
    """
    mid = fresh_meeting["id"]
    seg_docs = [
        {
            "_id": f"final-seg-{i}",
            "meeting_id": mid,
            "start_ms": i * 4000,
            "end_ms": (i + 1) * 4000,
            "speaker": "Speaker A" if i % 2 == 0 else "Speaker B",
            "text": text,
            "confidence": 0.9,
        }
        for i, text in enumerate(
            [
                "Welcome to the planning sync.",
                "We need to ship the dashboard by next quarter.",
                "Alice will own the backend migration work.",
                "Decision: defer the mobile app until Q4.",
            ]
        )
    ]
    await db.transcript_segments.insert_many(seg_docs)

    try:
        resp = await client.post(
            "/finalize",
            json={"meeting_id": mid},
            timeout=300.0,
        )
        assert resp.status_code == 200, resp.text
        body = resp.json()
        assert ("success" in body) or ("error" in body), (
            f"unexpected finalize body shape: {body}"
        )
        if "success" in body:
            assert body["success"] is True
            assert body["meeting_id"] == mid
    finally:
        await db.transcript_segments.delete_many({"meeting_id": mid})
        await db.decisions.delete_many({"meeting_id": mid})
        await db.action_items.delete_many({"meeting_id": mid})
        await db.highlights.delete_many({"meeting_id": mid})
        await db.speakers.delete_many({"label": {"$in": ["Speaker A", "Speaker B"]}})
        await db.topics.delete_many({"project_id": fresh_meeting["project_id"]})
        await db.meeting_topics.delete_many({"meeting_id": mid})
        await db.blockers.delete_many({"meeting_id": mid})
        await db.files.delete_many({"meeting_id": mid})
        # Also clean any master doc this run created.
        await db.files.delete_many({"project_id": fresh_meeting["project_id"], "kind": "master"})


@pytest.mark.asyncio
async def test_finalize_unknown_meeting_returns_error_body(
    client: httpx.AsyncClient,
) -> None:
    """The finalize route returns `{"error": "not found"}` (200) on unknown ids."""
    resp = await client.post("/finalize", json={"meeting_id": "no-such-meeting"})
    assert resp.status_code == 200
    assert resp.json() == {"error": "not found"}
