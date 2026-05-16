from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_env: Literal["development", "production", "test"] = "development"
    host: str = "0.0.0.0"  # noqa: S104
    port: int = 8000

    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "tauri://localhost",
    ]

    # AI
    ai_provider: Literal["groq", "gemini", "ollama", "hybrid"] = "hybrid"
    groq_api_key: str | None = None
    gemini_api_key: str | None = None

    # Ollama (self-hosted)
    ollama_base_url: str = "http://ollama:11434"
    ollama_chat_model: str = "llama3.2:3b"
    ollama_embed_model: str = "nomic-embed-text"

    # MongoDB
    mongo_url: str = "mongodb://localhost:27017/summit"

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # Object storage (S3-compatible, e.g. Garage / MinIO / AWS S3)
    s3_endpoint: str = "http://garage:3900"
    s3_region: str = "garage"
    s3_access_key: str = "GK0123456789abcdef01234567"
    s3_secret_key: str = "7c2f6b8e9d4a3f1c5b8e2d9a7c4f1b6e9d2a5c8f3b6e9d2a7c4f1b6e9d2a5c8f"  # noqa: S105
    s3_bucket_recordings: str = "recordings"
    s3_bucket_exports: str = "exports"
    s3_bucket_attachments: str = "attachments"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
