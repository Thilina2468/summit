"""Summit API — FastAPI backend with Groq AI."""

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.config import get_settings
from app.db.mongo import connect, disconnect

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    await connect()
    try:
        yield
    finally:
        await disconnect()


app = FastAPI(
    title="summit",
    version=__version__,
    description="AI meeting intelligence backend — Groq + Gemini powered.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routes
from app.routes.attachments import router as attachments_router
from app.routes.audio import router as audio_router
from app.routes.chat import router as chat_router
from app.routes.files import router as files_router
from app.routes.finalize import router as finalize_router
from app.routes.folders import router as folders_router
from app.routes.generate import router as generate_router
from app.routes.meetings import router as meetings_router
from app.routes.projects import router as projects_router
from app.routes.search import router as search_router
from app.routes.stats import router as stats_router
from app.routes.transcribe import router as transcribe_router
from app.routes.voice import router as voice_router

app.include_router(projects_router)
app.include_router(folders_router)
app.include_router(meetings_router)
app.include_router(chat_router)
app.include_router(search_router)
app.include_router(finalize_router)
app.include_router(generate_router)
app.include_router(stats_router)
app.include_router(transcribe_router)
app.include_router(voice_router)
app.include_router(audio_router)
app.include_router(attachments_router)
app.include_router(files_router)


@app.get("/health", tags=["meta"])
def health() -> dict:
    return {"status": "ok", "version": __version__, "env": settings.app_env}


@app.get("/", tags=["meta"])
def root() -> dict:
    return {"name": "summit", "version": __version__, "provider": settings.ai_provider}
