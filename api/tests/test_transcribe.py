"""Live transcription endpoints — chunked POST + SSE stream."""

from __future__ import annotations

import asyncio
import io
import wave
from typing import Any

import httpx
import pytest


def _silent_wav(seconds: float = 1.0, framerate: int = 16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(framerate)
        w.writeframes(b"\x00\x00" * int(seconds * framerate))
    return buf.getvalue()


@pytest.mark.asyncio
async def test_transcribe_chunk_returns_segments_key(
    client: httpx.AsyncClient, fresh_meeting: dict[str, Any]
) -> None:
    """Whisper may produce no segments on silence — we only assert the shape."""
    mid = fresh_meeting["id"]
    files = {"audio": ("chunk.wav", _silent_wav(), "audio/wav")}
    data = {"start_ms": "0", "duration_ms": "1000"}

    resp = await client.post(
        f"/meetings/{mid}/transcribe-chunk",
        files=files,
        data=data,
        timeout=60.0,
    )
    # Groq may be unreachable / unauthorised — accept either a 200 with segments
    # or a 5xx as an environment failure that we surface as xfail.
    if resp.status_code >= 500:
        pytest.xfail(f"upstream transcription error: {resp.status_code} {resp.text}")

    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert "segments" in body
    assert isinstance(body["segments"], list)


@pytest.mark.asyncio
async def test_transcribe_chunk_unknown_meeting_returns_404(
    client: httpx.AsyncClient,
) -> None:
    files = {"audio": ("x.wav", _silent_wav(0.1), "audio/wav")}
    data = {"start_ms": "0"}
    resp = await client.post(
        "/meetings/no-such/transcribe-chunk", files=files, data=data
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_transcribe_stream_emits_at_least_one_event(
    client: httpx.AsyncClient, fresh_meeting: dict[str, Any]
) -> None:
    """SSE — connect and verify at least one event arrives within ~2s."""
    mid = fresh_meeting["id"]

    received_events: list[bytes] = []

    async with httpx.AsyncClient(
        base_url=str(client.base_url), timeout=5.0
    ) as raw:
        async with raw.stream("GET", f"/meetings/{mid}/transcribe-stream") as stream:
            assert stream.status_code == 200

            async def consume() -> None:
                async for chunk in stream.aiter_raw():
                    received_events.append(chunk)
                    if b"data:" in b"".join(received_events):
                        break

            try:
                await asyncio.wait_for(consume(), timeout=3.0)
            except (TimeoutError, asyncio.TimeoutError):
                pass

    blob = b"".join(received_events)
    assert b"data:" in blob, f"no SSE events received: {blob!r}"


@pytest.mark.asyncio
async def test_transcribe_stream_unknown_meeting_returns_404(
    client: httpx.AsyncClient,
) -> None:
    resp = await client.get("/meetings/no-such/transcribe-stream")
    assert resp.status_code == 404
