"""S3-compatible object storage (Garage) — async helpers via aioboto3."""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import TYPE_CHECKING, AsyncIterator

import aioboto3
from botocore.config import Config

from app.config import get_settings

if TYPE_CHECKING:
    from types_aiobotocore_s3.client import S3Client


_S3_ADDRESSING_STYLE: str = "path"
_SIGNATURE_VERSION: str = "s3v4"

_session: aioboto3.Session | None = None


def _get_session() -> aioboto3.Session:
    """Lazy-init a process-wide aioboto3 Session."""
    global _session
    if _session is None:
        _session = aioboto3.Session()
    return _session


def _client_config() -> Config:
    return Config(
        signature_version=_SIGNATURE_VERSION,
        s3={"addressing_style": _S3_ADDRESSING_STYLE},
    )


@asynccontextmanager
async def _s3_client() -> AsyncIterator["S3Client"]:
    """Yield an async S3 client configured for Garage (path-style addressing)."""
    settings = get_settings()
    session = _get_session()
    async with session.client(
        "s3",
        endpoint_url=settings.s3_endpoint,
        region_name=settings.s3_region,
        aws_access_key_id=settings.s3_access_key,
        aws_secret_access_key=settings.s3_secret_key,
        config=_client_config(),
    ) as client:
        yield client


async def upload_bytes(bucket: str, key: str, data: bytes, content_type: str) -> None:
    """Upload raw bytes to `bucket/key` with the given MIME type."""
    async with _s3_client() as s3:
        await s3.put_object(
            Bucket=bucket,
            Key=key,
            Body=data,
            ContentType=content_type,
        )


async def download_bytes(bucket: str, key: str) -> bytes:
    """Download an object from `bucket/key` and return its full body."""
    async with _s3_client() as s3:
        resp = await s3.get_object(Bucket=bucket, Key=key)
        async with resp["Body"] as stream:
            data: bytes = await stream.read()
            return data


async def presigned_get(bucket: str, key: str, expires_in: int = 3600) -> str:
    """Return a presigned GET URL for `bucket/key`, valid for `expires_in` seconds."""
    async with _s3_client() as s3:
        url: str = await s3.generate_presigned_url(
            "get_object",
            Params={"Bucket": bucket, "Key": key},
            ExpiresIn=expires_in,
        )
        return url


async def delete_object(bucket: str, key: str) -> None:
    """Delete an object at `bucket/key`. Idempotent — does not raise if missing."""
    async with _s3_client() as s3:
        await s3.delete_object(Bucket=bucket, Key=key)
