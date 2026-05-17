"""Async SQLite engine and session factory."""

import os
from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlmodel import SQLModel
from sqlmodel.ext.asyncio.session import AsyncSession

from app.config import get_settings

settings = get_settings()

# Ensure data directory exists
os.makedirs("data", exist_ok=True)

engine = create_async_engine(settings.database_url, echo=False)
async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


async def init_db() -> None:
    """Create all tables, then apply any in-place column migrations."""
    from sqlalchemy import text

    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)
        # Idempotent: add columns introduced after the table already existed.
        mtg_cols = {row[1] for row in (await conn.execute(text("PRAGMA table_info(meetings)"))).fetchall()}
        if "description" not in mtg_cols:
            await conn.execute(text("ALTER TABLE meetings ADD COLUMN description TEXT"))

        proj_cols = {row[1] for row in (await conn.execute(text("PRAGMA table_info(projects)"))).fetchall()}
        if "brief_text" not in proj_cols:
            await conn.execute(text("ALTER TABLE projects ADD COLUMN brief_text TEXT"))
        if "brief_generated_at" not in proj_cols:
            await conn.execute(text("ALTER TABLE projects ADD COLUMN brief_generated_at TEXT"))


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    """Dependency: yields an async DB session."""
    async with async_session() as session:
        yield session
