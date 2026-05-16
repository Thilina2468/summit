"""Project CRUD against the live API."""

from __future__ import annotations

from typing import Any

import httpx
import pytest

from tests.conftest import TEST_NAME_PREFIX


@pytest.mark.asyncio
async def test_create_list_get_patch_delete(client: httpx.AsyncClient) -> None:
    # Create
    create_resp = await client.post(
        "/projects",
        json={
            "name": f"{TEST_NAME_PREFIX}crud",
            "category": "media",
            "description": "crud test",
        },
    )
    assert create_resp.status_code == 201
    pid: str = create_resp.json()["id"]
    assert isinstance(pid, str) and pid

    try:
        # List
        list_resp = await client.get("/projects")
        assert list_resp.status_code == 200
        ids = [p["id"] for p in list_resp.json()]
        assert pid in ids

        # Get
        get_resp = await client.get(f"/projects/{pid}")
        assert get_resp.status_code == 200
        body = get_resp.json()
        assert body["id"] == pid
        assert body["name"] == f"{TEST_NAME_PREFIX}crud"
        assert body["category"] == "media"

        # Patch — rename
        patch_resp = await client.patch(
            f"/projects/{pid}", json={"name": f"{TEST_NAME_PREFIX}renamed"}
        )
        assert patch_resp.status_code == 200
        assert patch_resp.json()["name"] == f"{TEST_NAME_PREFIX}renamed"
    finally:
        # Delete
        del_resp = await client.delete(f"/projects/{pid}")
        assert del_resp.status_code == 200
        assert del_resp.json()["deleted"] is True


@pytest.mark.asyncio
async def test_category_filter(client: httpx.AsyncClient) -> None:
    """`?category=` should filter the listing."""
    # Create two projects, different categories.
    saas_id = (
        await client.post(
            "/projects",
            json={"name": f"{TEST_NAME_PREFIX}saas-filter", "category": "saas"},
        )
    ).json()["id"]
    media_id = (
        await client.post(
            "/projects",
            json={"name": f"{TEST_NAME_PREFIX}media-filter", "category": "media"},
        )
    ).json()["id"]

    try:
        resp = await client.get("/projects", params={"category": "saas"})
        assert resp.status_code == 200
        cats: list[str] = [p["category"] for p in resp.json()]
        assert all(c == "saas" for c in cats), f"unexpected categories: {cats}"
        ids = [p["id"] for p in resp.json()]
        assert saas_id in ids
        assert media_id not in ids
    finally:
        await client.delete(f"/projects/{saas_id}")
        await client.delete(f"/projects/{media_id}")


@pytest.mark.asyncio
async def test_patch_folder_id_propagates(
    client: httpx.AsyncClient, fresh_project: dict[str, Any], fresh_folder: dict[str, Any]
) -> None:
    resp = await client.patch(
        f"/projects/{fresh_project['id']}", json={"folder_id": fresh_folder["id"]}
    )
    assert resp.status_code == 200
    assert resp.json()["folder_id"] == fresh_folder["id"]

    # Confirm via GET — independent read.
    get_resp = await client.get(f"/projects/{fresh_project['id']}")
    assert get_resp.json()["folder_id"] == fresh_folder["id"]


@pytest.mark.asyncio
async def test_delete_is_idempotent(client: httpx.AsyncClient) -> None:
    create_resp = await client.post(
        "/projects", json={"name": f"{TEST_NAME_PREFIX}idempotent"}
    )
    pid = create_resp.json()["id"]

    first = await client.delete(f"/projects/{pid}")
    second = await client.delete(f"/projects/{pid}")

    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json()["deleted"] is True
    assert second.json()["deleted"] is True


@pytest.mark.asyncio
async def test_patch_unknown_project_returns_404(client: httpx.AsyncClient) -> None:
    resp = await client.patch(
        "/projects/does-not-exist", json={"name": "nope"}
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_create_with_invalid_folder_id_returns_400(
    client: httpx.AsyncClient,
) -> None:
    resp = await client.post(
        "/projects",
        json={"name": f"{TEST_NAME_PREFIX}bad-folder", "folder_id": "bogus"},
    )
    assert resp.status_code == 400
