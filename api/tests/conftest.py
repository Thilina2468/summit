"""Shared fixtures for the live-API test suite.

Tests run inside the `api` container via `docker compose exec`, and hit the
already-running uvicorn process on `http://localhost:8000`. Mongo + Garage are
real services in the same compose network.

Conventions
-----------
- Every fixture cleans up its own ephemeral data on teardown.
- Names of ephemeral docs are prefixed with `test-` so a final sweep at
  session-end can wipe any leaked test data without touching real records.
"""

from __future__ import annotations

import os
from collections.abc import AsyncIterator
from typing import Any

import httpx
import pytest
import pytest_asyncio
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

# Base URL of the live API; tests run inside the same container.
API_BASE_URL: str = os.getenv("TEST_API_URL", "http://localhost:8000")

# Mongo URL inside the compose network.
MONGO_URL: str = os.getenv("MONGO_URL", "mongodb://mongo:27017/summit")

# Marker prefix for ephemeral test data — used by the session sweep.
TEST_NAME_PREFIX: str = "test-"


def pytest_collection_modifyitems(config: pytest.Config, items: list[pytest.Item]) -> None:
    """No-op hook — kept for future filter logic. Strict markers come from pyproject.toml."""
    return None


@pytest_asyncio.fixture
async def client() -> AsyncIterator[httpx.AsyncClient]:
    """Async HTTP client pointed at the live API."""
    async with httpx.AsyncClient(base_url=API_BASE_URL, timeout=30.0) as c:
        yield c


@pytest_asyncio.fixture
async def db() -> AsyncIterator[AsyncIOMotorDatabase]:
    """Async Mongo handle for tests that need to seed/inspect documents directly."""
    motor_client: AsyncIOMotorClient = AsyncIOMotorClient(MONGO_URL, tz_aware=False)
    try:
        yield motor_client.get_default_database()
    finally:
        motor_client.close()


@pytest_asyncio.fixture
async def fresh_project(client: httpx.AsyncClient) -> AsyncIterator[dict[str, Any]]:
    """Create an ephemeral project, yield its full body, delete on teardown."""
    payload = {
        "name": f"{TEST_NAME_PREFIX}project",
        "category": "saas",
        "description": "ephemeral test project",
    }
    resp = await client.post("/projects", json=payload)
    assert resp.status_code == 201, resp.text
    pid = resp.json()["id"]
    try:
        yield {"id": pid, **payload}
    finally:
        await client.delete(f"/projects/{pid}")


@pytest_asyncio.fixture
async def fresh_meeting(
    client: httpx.AsyncClient, fresh_project: dict[str, Any]
) -> AsyncIterator[dict[str, Any]]:
    """Create an ephemeral meeting under `fresh_project`."""
    payload = {
        "project_id": fresh_project["id"],
        "title": f"{TEST_NAME_PREFIX}meeting",
        "type": "in_person",
    }
    resp = await client.post("/meetings", json=payload)
    assert resp.status_code == 201, resp.text
    mid = resp.json()["id"]
    try:
        yield {"id": mid, **payload}
    finally:
        await client.delete(f"/meetings/{mid}")


@pytest_asyncio.fixture
async def fresh_folder(client: httpx.AsyncClient) -> AsyncIterator[dict[str, Any]]:
    """Create an ephemeral folder."""
    payload = {"name": f"{TEST_NAME_PREFIX}folder"}
    resp = await client.post("/folders", json=payload)
    assert resp.status_code == 201, resp.text
    fid = resp.json()["id"]
    try:
        yield {"id": fid, **payload}
    finally:
        await client.delete(f"/folders/{fid}")
