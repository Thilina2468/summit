"""Folder CRUD + cycle prevention against the live API."""

from __future__ import annotations

import httpx
import pytest

from tests.conftest import TEST_NAME_PREFIX


@pytest.mark.asyncio
async def test_list_folders_returns_list(client: httpx.AsyncClient) -> None:
    resp = await client.get("/folders")
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


@pytest.mark.asyncio
async def test_create_top_level_and_nested(client: httpx.AsyncClient) -> None:
    top_resp = await client.post(
        "/folders", json={"name": f"{TEST_NAME_PREFIX}top"}
    )
    assert top_resp.status_code == 201
    top_id = top_resp.json()["id"]

    nested_resp = await client.post(
        "/folders",
        json={"name": f"{TEST_NAME_PREFIX}nested", "parent_id": top_id},
    )
    assert nested_resp.status_code == 201
    nested_id = nested_resp.json()["id"]

    try:
        folders = (await client.get("/folders")).json()
        by_id = {f["id"]: f for f in folders}
        assert top_id in by_id and by_id[top_id]["parent_id"] is None
        assert nested_id in by_id and by_id[nested_id]["parent_id"] == top_id
    finally:
        await client.delete(f"/folders/{nested_id}")
        await client.delete(f"/folders/{top_id}")


@pytest.mark.asyncio
async def test_patch_rename(client: httpx.AsyncClient) -> None:
    fid = (
        await client.post("/folders", json={"name": f"{TEST_NAME_PREFIX}rename"})
    ).json()["id"]
    try:
        resp = await client.patch(
            f"/folders/{fid}", json={"name": f"{TEST_NAME_PREFIX}renamed"}
        )
        assert resp.status_code == 200
        assert resp.json()["name"] == f"{TEST_NAME_PREFIX}renamed"
    finally:
        await client.delete(f"/folders/{fid}")


@pytest.mark.asyncio
async def test_patch_move(client: httpx.AsyncClient) -> None:
    a = (
        await client.post("/folders", json={"name": f"{TEST_NAME_PREFIX}A"})
    ).json()["id"]
    b = (
        await client.post("/folders", json={"name": f"{TEST_NAME_PREFIX}B"})
    ).json()["id"]
    try:
        resp = await client.patch(f"/folders/{b}", json={"parent_id": a})
        assert resp.status_code == 200
        assert resp.json()["parent_id"] == a
    finally:
        await client.delete(f"/folders/{b}")
        await client.delete(f"/folders/{a}")


@pytest.mark.asyncio
async def test_cycle_prevention_returns_400(client: httpx.AsyncClient) -> None:
    a = (
        await client.post("/folders", json={"name": f"{TEST_NAME_PREFIX}cycA"})
    ).json()["id"]
    b = (
        await client.post(
            "/folders", json={"name": f"{TEST_NAME_PREFIX}cycB", "parent_id": a}
        )
    ).json()["id"]
    try:
        # Try to make A a child of B → would create cycle (A→B→A).
        resp = await client.patch(f"/folders/{a}", json={"parent_id": b})
        assert resp.status_code == 400
    finally:
        await client.delete(f"/folders/{b}")
        await client.delete(f"/folders/{a}")


@pytest.mark.asyncio
async def test_self_parent_returns_400(client: httpx.AsyncClient) -> None:
    fid = (
        await client.post("/folders", json={"name": f"{TEST_NAME_PREFIX}selfp"})
    ).json()["id"]
    try:
        resp = await client.patch(f"/folders/{fid}", json={"parent_id": fid})
        assert resp.status_code == 400
    finally:
        await client.delete(f"/folders/{fid}")


@pytest.mark.asyncio
async def test_delete_promotes_children_and_nulls_projects(
    client: httpx.AsyncClient,
) -> None:
    parent = (
        await client.post("/folders", json={"name": f"{TEST_NAME_PREFIX}delete-parent"})
    ).json()["id"]
    child = (
        await client.post(
            "/folders",
            json={"name": f"{TEST_NAME_PREFIX}delete-child", "parent_id": parent},
        )
    ).json()["id"]
    project_id = (
        await client.post(
            "/projects",
            json={
                "name": f"{TEST_NAME_PREFIX}delete-project",
                "folder_id": parent,
            },
        )
    ).json()["id"]

    try:
        # Delete the parent.
        del_resp = await client.delete(f"/folders/{parent}")
        assert del_resp.status_code == 200

        # Child should now be top-level.
        folders = (await client.get("/folders")).json()
        by_id = {f["id"]: f for f in folders}
        assert child in by_id
        assert by_id[child]["parent_id"] is None

        # Project's folder_id should be null.
        proj_body = (await client.get(f"/projects/{project_id}")).json()
        assert proj_body["folder_id"] is None
    finally:
        await client.delete(f"/projects/{project_id}")
        await client.delete(f"/folders/{child}")
