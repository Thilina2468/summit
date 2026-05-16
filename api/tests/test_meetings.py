"""Meeting CRUD + detail endpoints against the live API."""

from __future__ import annotations

from typing import Any

import httpx
import pytest

from tests.conftest import TEST_NAME_PREFIX


@pytest.mark.asyncio
async def test_create_list_get_detail_delete(
    client: httpx.AsyncClient, fresh_project: dict[str, Any]
) -> None:
    pid = fresh_project["id"]
    create_resp = await client.post(
        "/meetings",
        json={
            "project_id": pid,
            "title": f"{TEST_NAME_PREFIX}meeting-crud",
            "type": "online",
        },
    )
    assert create_resp.status_code == 201
    mid = create_resp.json()["id"]

    try:
        # List, filtered by project_id.
        list_resp = await client.get("/meetings", params={"project_id": pid})
        assert list_resp.status_code == 200
        ids = [m["id"] for m in list_resp.json()]
        assert mid in ids

        # Get detail.
        detail = await client.get(f"/meetings/{mid}")
        assert detail.status_code == 200
        body = detail.json()
        assert body["meeting"]["id"] == mid
        assert body["meeting"]["title"] == f"{TEST_NAME_PREFIX}meeting-crud"
        # Empty associations on a brand-new meeting.
        assert body["segments"] == []
        assert body["decisions"] == []
        assert body["action_items"] == []
        assert body["highlights"] == []
    finally:
        del_resp = await client.delete(f"/meetings/{mid}")
        assert del_resp.status_code == 200
        assert del_resp.json()["deleted"] is True


@pytest.mark.asyncio
async def test_detail_subresource_shape(
    client: httpx.AsyncClient, fresh_meeting: dict[str, Any]
) -> None:
    """All `/meetings/{mid}/<sub>` endpoints return `{<sub>: []}` for an empty meeting."""
    mid = fresh_meeting["id"]
    for path, key in [
        ("segments", "segments"),
        ("decisions", "decisions"),
        ("action-items", "action_items"),
        ("highlights", "highlights"),
        ("speakers", "speakers"),
    ]:
        resp = await client.get(f"/meetings/{mid}/{path}")
        assert resp.status_code == 200, f"{path} returned {resp.status_code}: {resp.text}"
        body = resp.json()
        assert key in body, f"{path} response missing key '{key}': {body}"
        assert body[key] == []


@pytest.mark.asyncio
async def test_get_unknown_meeting_returns_error_body(client: httpx.AsyncClient) -> None:
    """Route returns `{"error": "not found"}` (not 404) on unknown id."""
    resp = await client.get("/meetings/no-such-id")
    assert resp.status_code == 200
    assert resp.json() == {"error": "not found"}
