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
    ai_provider: Literal["groq", "gemini", "ollama"] = "groq"
    groq_api_key: str | None = None
    gemini_api_key: str | None = None

    # Optional Ollama override for /voice answers (keeps Groq Whisper for STT).
    # When ollama_chat_model is set, _stream_answer routes the chat call to
    # the local Ollama server instead of the configured ai_provider. Leave
    # unset for normal Groq-Llama behaviour.
    ollama_base_url: str = "http://localhost:11434"
    ollama_chat_model: str | None = None

    # MongoDB
    mongo_url: str = "mongodb://localhost:27017/summit"

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # SQLite (fallback / legacy)
    database_url: str = "sqlite+aiosqlite:///./data/summit.db"

    # Storage
    storage_provider: Literal["local", "r2"] = "local"
    storage_path: str = "./data/storage"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
