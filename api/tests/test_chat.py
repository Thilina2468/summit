"""Streaming chat — POSTs a question, reads SSE for chunks."""

from __future__ import annotations

import asyncio
from typing import Any

import httpx
import pytest


@pytest.mark.slow
@pytest.mark.requires_groq
@pytest.mark.asyncio
async def test_chat_streams_at_least_one_chunk(
    client: httpx.AsyncClient, fresh_project: dict[str, Any]
) -> None:
    received: list[bytes] = []

    async with httpx.AsyncClient(
        base_url=str(client.base_url), timeout=30.0
    ) as raw:
        async with raw.stream(
            "POST",
            "/chat",
            json={
                "project_id": fresh_project["id"],
                "message": "Hello, what is this project about?",
            },
        ) as stream:
            if stream.status_code >= 500:
                body = await stream.aread()
                pytest.xfail(
                    f"upstream chat error: {stream.status_code} {body[:200]!r}"
                )
            assert stream.status_code == 200

            async def consume() -> None:
                async for chunk in stream.aiter_raw():
                    received.append(chunk)
                    blob = b"".join(received)
                    if b"data:" in blob and (b"text" in blob or b"[DONE]" in blob):
                        break

            try:
                await asyncio.wait_for(consume(), timeout=20.0)
            except (TimeoutError, asyncio.TimeoutError):
                pass

    blob = b"".join(received)
    assert b"data:" in blob, f"no SSE data lines received: {blob!r}"
