"""Hybrid search endpoint — checks shape; results may be empty depending on data."""

from __future__ import annotations

from typing import Any

import httpx
import pytest
from motor.motor_asyncio import AsyncIOMotorDatabase


@pytest.mark.asyncio
async def test_search_with_no_meetings_returns_empty_results(
    client: httpx.AsyncClient, fresh_project: dict[str, Any]
) -> None:
    resp = await client.get(
        "/search", params={"project_id": fresh_project["id"], "q": "anything"}
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body == {"results": []}


@pytest.mark.asyncio
async def test_search_finds_keyword_match(
    client: httpx.AsyncClient,
    db: AsyncIOMotorDatabase,
    fresh_meeting: dict[str, Any],
) -> None:
    mid = fresh_meeting["id"]
    # Seed a transcript segment directly into Mongo to avoid hitting Whisper.
    segment_doc = {
        "_id": "seg-test-search",
        "meeting_id": mid,
        "start_ms": 0,
        "end_ms": 5000,
        "speaker": "Speaker",
        "text": "We agreed the project budget is one million dollars.",
        "confidence": 0.95,
    }
    await db.transcript_segments.insert_one(segment_doc)

    try:
        resp = await client.get(
            "/search",
            params={
                "project_id": fresh_meeting["project_id"],
                "q": "budget",
                "top_k": 5,
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert "results" in body
        assert isinstance(body["results"], list)
        # Keyword match should surface our seeded segment.
        ids = [r["id"] for r in body["results"]]
        assert "seg-test-search" in ids
        match = next(r for r in body["results"] if r["id"] == "seg-test-search")
        assert match["meeting_id"] == mid
        assert match["text"] == segment_doc["text"]
    finally:
        await db.transcript_segments.delete_one({"_id": "seg-test-search"})


@pytest.mark.asyncio
async def test_search_returns_results_shape_for_nonmatching_query(
    client: httpx.AsyncClient,
    db: AsyncIOMotorDatabase,
    fresh_meeting: dict[str, Any],
) -> None:
    """Query that matches nothing should still return `{results: []}`."""
    segment_doc = {
        "_id": "seg-test-no-match",
        "meeting_id": fresh_meeting["id"],
        "start_ms": 0,
        "end_ms": 1000,
        "speaker": "Speaker",
        "text": "Hello world",
    }
    await db.transcript_segments.insert_one(segment_doc)
    try:
        resp = await client.get(
            "/search",
            params={
                "project_id": fresh_meeting["project_id"],
                "q": "zxqwertyunmatched",
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert isinstance(body["results"], list)
    finally:
        await db.transcript_segments.delete_one({"_id": "seg-test-no-match"})
