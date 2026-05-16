from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app import __version__
from app.config import get_settings

settings = get_settings()

app = FastAPI(
    title="summit",
    version=__version__,
    description="Local backend for the summit meeting summariser.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class HealthResponse(BaseModel):
    status: str
    version: str
    env: str


@app.get("/health", response_model=HealthResponse, tags=["meta"])
def health() -> HealthResponse:
    return HealthResponse(status="ok", version=__version__, env=settings.app_env)


@app.get("/", tags=["meta"])
def root() -> dict[str, str]:
    return {"name": "summit", "version": __version__}
