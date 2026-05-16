"""Audio upload + presigned-URL retrieval against the live API + Garage."""

from __future__ import annotations

import io
import wave
from typing import Any

import httpx
import pytest


def _make_silent_wav(seconds: float = 0.5, framerate: int = 8000) -> bytes:
    """Generate a tiny valid WAV blob (mono, 16-bit PCM silence)."""
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(framerate)
        n_frames = int(seconds * framerate)
        w.writeframes(b"\x00\x00" * n_frames)
    return buf.getvalue()


@pytest.mark.asyncio
async def test_upload_audio_and_retrieve_presigned(
    client: httpx.AsyncClient, fresh_meeting: dict[str, Any]
) -> None:
    mid = fresh_meeting["id"]
    wav_bytes = _make_silent_wav()
    assert len(wav_bytes) > 44  # WAV header + some frames

    # Upload.
    files = {"audio": (f"{mid}.wav", wav_bytes, "audio/wav")}
    up_resp = await client.post(f"/meetings/{mid}/audio", files=files)
    assert up_resp.status_code == 200, up_resp.text
    audio_key = up_resp.json()["audio_key"]
    assert audio_key.startswith(mid)

    # Detail should show the audio_key was set.
    detail = await client.get(f"/meetings/{mid}")
    assert detail.json()["meeting"]["audio_key"] == audio_key

    # Presigned URL.
    url_resp = await client.get(f"/meetings/{mid}/audio")
    assert url_resp.status_code == 200
    url = url_resp.json()["url"]
    assert isinstance(url, str) and url.startswith("http")

    # The presigned URL points at the Garage hostname inside the compose network,
    # which is reachable from inside the api container. The URL was signed for
    # `get_object`, so we use GET (HEAD requires its own signature) and stream
    # only the response headers to avoid pulling the whole body.
    async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as raw:
        async with raw.stream("GET", url) as resp:
            assert resp.status_code == 200, (
                f"presigned GET failed: {resp.status_code}"
            )
            content_length = int(resp.headers.get("content-length", "0"))
            assert content_length == len(wav_bytes)


@pytest.mark.asyncio
async def test_upload_audio_unknown_meeting_returns_404(client: httpx.AsyncClient) -> None:
    files = {"audio": ("x.wav", _make_silent_wav(), "audio/wav")}
    resp = await client.post("/meetings/no-such-meeting/audio", files=files)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_upload_empty_audio_returns_400(
    client: httpx.AsyncClient, fresh_meeting: dict[str, Any]
) -> None:
    files = {"audio": ("empty.wav", b"", "audio/wav")}
    resp = await client.post(f"/meetings/{fresh_meeting['id']}/audio", files=files)
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_get_audio_url_when_none_uploaded_returns_404(
    client: httpx.AsyncClient, fresh_meeting: dict[str, Any]
) -> None:
    resp = await client.get(f"/meetings/{fresh_meeting['id']}/audio")
    assert resp.status_code == 404
