"""Studio per-kind generators — happy-path summary against the live Groq API."""

from __future__ import annotations

from typing import Any

import httpx
import pytest
from motor.motor_asyncio import AsyncIOMotorDatabase


async def _seed_segments(db: AsyncIOMotorDatabase, mid: str) -> list[str]:
    """Insert a few fake transcript segments so `/generate/*` has content."""
    docs = [
        {
            "_id": f"gen-seg-{i}",
            "meeting_id": mid,
            "start_ms": i * 5000,
            "end_ms": (i + 1) * 5000,
            "speaker": "Speaker A" if i % 2 == 0 else "Speaker B",
            "text": text,
            "confidence": 0.9,
        }
        for i, text in enumerate(
            [
                "We are kicking off the Q3 roadmap planning meeting today.",
                "Our top priority is to launch the new dashboard by August.",
                "Action: Alice will draft the engineering plan by Friday.",
                "We agreed to defer the analytics rewrite to Q4.",
            ]
        )
    ]
    await db.transcript_segments.insert_many(docs)
    return [d["_id"] for d in docs]


@pytest.mark.slow
@pytest.mark.requires_groq
@pytest.mark.asyncio
async def test_generate_summary_returns_content(
    client: httpx.AsyncClient,
    db: AsyncIOMotorDatabase,
    fresh_meeting: dict[str, Any],
) -> None:
    mid = fresh_meeting["id"]
    seg_ids = await _seed_segments(db, mid)
    try:
        resp = await client.post(
            f"/meetings/{mid}/generate/summary", timeout=120.0
        )
        if resp.status_code >= 500:
            pytest.xfail(
                f"upstream generate error (likely Groq unavailable): "
                f"{resp.status_code} {resp.text[:200]}"
            )
        assert resp.status_code == 200, resp.text
        body = resp.json()
        assert body["kind"] == "summary"
        assert isinstance(body["content"], str)
        assert len(body["content"]) > 0
        assert isinstance(body["version"], int)
        assert body["version"] >= 1
    finally:
        await db.transcript_segments.delete_many({"_id": {"$in": seg_ids}})
        # Clean up the FileDoc this test inserts.
        await db.files.delete_many({"meeting_id": mid})


@pytest.mark.asyncio
async def test_generate_with_no_transcript_returns_400(
    client: httpx.AsyncClient, fresh_meeting: dict[str, Any]
) -> None:
    resp = await client.post(
        f"/meetings/{fresh_meeting['id']}/generate/summary"
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_generate_unknown_meeting_returns_404(
    client: httpx.AsyncClient,
) -> None:
    resp = await client.post("/meetings/no-such/generate/summary")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_generate_unknown_kind_returns_422(
    client: httpx.AsyncClient, fresh_meeting: dict[str, Any]
) -> None:
    """Pydantic Literal rejects unknown kinds at the validation layer (422)."""
    resp = await client.post(
        f"/meetings/{fresh_meeting['id']}/generate/bogus-kind"
    )
    assert resp.status_code == 422
