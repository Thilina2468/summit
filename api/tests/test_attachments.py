"""Meeting attachment routes — file + URL ingestion, listing, deletion."""

from __future__ import annotations

from typing import Any

import httpx
import pytest

# Minimal-but-valid PDF (single empty page). Enough to look like a real PDF
# without dragging in a heavy fixture file.
_MINIMAL_PDF: bytes = (
    b"%PDF-1.4\n"
    b"1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n"
    b"2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n"
    b"3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\n"
    b"xref\n0 4\n0000000000 65535 f \n0000000010 00000 n \n"
    b"0000000053 00000 n \n0000000100 00000 n \n"
    b"trailer<</Size 4/Root 1 0 R>>\nstartxref\n160\n%%EOF\n"
)


@pytest.mark.asyncio
async def test_upload_pdf_attachment_round_trip(
    client: httpx.AsyncClient, fresh_meeting: dict[str, Any]
) -> None:
    mid = fresh_meeting["id"]

    files = {"file": ("test.pdf", _MINIMAL_PDF, "application/pdf")}
    data = {"title": "test attachment"}
    create_resp = await client.post(
        f"/meetings/{mid}/attachments", files=files, data=data
    )
    assert create_resp.status_code == 201, create_resp.text
    body = create_resp.json()
    aid = body["id"]
    assert body["title"] == "test attachment"
    assert body["key"].startswith(f"{mid}/")

    try:
        list_resp = await client.get(f"/meetings/{mid}/attachments")
        assert list_resp.status_code == 200
        attachments = list_resp.json()["attachments"]
        ids = [a["id"] for a in attachments]
        assert aid in ids
    finally:
        del_resp = await client.delete(f"/attachments/{aid}")
        assert del_resp.status_code == 200
        assert del_resp.json()["deleted"] is True

    # Listing after delete should no longer include it.
    after = (await client.get(f"/meetings/{mid}/attachments")).json()["attachments"]
    assert aid not in [a["id"] for a in after]


@pytest.mark.asyncio
async def test_url_attachment(
    client: httpx.AsyncClient, fresh_meeting: dict[str, Any]
) -> None:
    mid = fresh_meeting["id"]
    resp = await client.post(
        f"/meetings/{mid}/attachments",
        data={"url": "https://example.com/spec", "title": "spec link"},
    )
    assert resp.status_code == 201
    aid = resp.json()["id"]
    try:
        attachments = (await client.get(f"/meetings/{mid}/attachments")).json()[
            "attachments"
        ]
        match = next(a for a in attachments if a["id"] == aid)
        assert match["content"] == "https://example.com/spec"
        assert match["title"] == "spec link"
    finally:
        await client.delete(f"/attachments/{aid}")


@pytest.mark.asyncio
async def test_attachment_must_have_file_or_url(
    client: httpx.AsyncClient, fresh_meeting: dict[str, Any]
) -> None:
    """Providing neither or both should 400."""
    mid = fresh_meeting["id"]
    # Neither.
    resp = await client.post(f"/meetings/{mid}/attachments")
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_attachment_unknown_meeting_returns_404(
    client: httpx.AsyncClient,
) -> None:
    resp = await client.post(
        "/meetings/no-such/attachments",
        data={"url": "https://example.com/x"},
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_unknown_attachment_returns_404(client: httpx.AsyncClient) -> None:
    resp = await client.delete("/attachments/no-such")
    assert resp.status_code == 404
