"""AI provider interface and factory."""

from __future__ import annotations

import json
import math
from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from typing import Any

from app.config import get_settings


@dataclass
class TranscriptSegment:
    start_ms: int
    end_ms: int
    speaker: str
    text: str
    confidence: float = 0.9
    id: str = ""


@dataclass
class TranscriptResult:
    segments: list[TranscriptSegment]
    language: str = "en"
    duration_ms: int = 0


@dataclass
class Citation:
    segment_id: str
    start_ms: int
    end_ms: int


@dataclass
class ExtractedDecision:
    statement: str
    rationale: str = ""
    dissenters: list[str] = field(default_factory=list)
    citations: list[Citation] = field(default_factory=list)
    confidence: float = 0.8


@dataclass
class ExtractedActionItem:
    title: str
    owner_speaker: str = ""
    due_date: str = ""
    priority: str = "medium"
    evidence_quote: str = ""
    evidence_segment_id: str = ""
    evidence_start_ms: int = 0
    confidence: float = 0.8


@dataclass
class ExtractedHighlight:
    start_ms: int
    end_ms: int
    label: str
    rationale: str = ""


@dataclass
class ExtractedBlocker:
    description: str
    owner: str = ""
    is_new: bool = True
    existing_blocker_id: str = ""


@dataclass
class DetectedChange:
    kind: str
    entity_type: str
    entity_id: str
    description: str
    before_snapshot: str = ""
    after_snapshot: str = ""


@dataclass
class MeetingEntities:
    decisions: list[ExtractedDecision] = field(default_factory=list)
    action_items: list[ExtractedActionItem] = field(default_factory=list)
    highlights: list[ExtractedHighlight] = field(default_factory=list)
    summary: str = ""


class AIProvider(ABC):
    name: str = "base"

    @abstractmethod
    async def transcribe(self, audio: bytes, mime_type: str) -> TranscriptResult: ...

    @abstractmethod
    async def embed(self, texts: list[str]) -> list[list[float]]: ...

    @abstractmethod
    async def extract_decisions(self, segments: list[TranscriptSegment]) -> list[ExtractedDecision]: ...

    @abstractmethod
    async def extract_action_items(self, segments: list[TranscriptSegment], speakers: list[str]) -> list[ExtractedActionItem]: ...

    @abstractmethod
    async def extract_highlights(self, segments: list[TranscriptSegment]) -> list[ExtractedHighlight]: ...

    @abstractmethod
    async def classify_topics(self, segments: list[TranscriptSegment]) -> list[str]: ...

    @abstractmethod
    async def summarize(self, segments: list[TranscriptSegment], flavor: str) -> str: ...

    @abstractmethod
    async def detect_changes(self, current: MeetingEntities, prior: list[MeetingEntities]) -> list[DetectedChange]: ...

    @abstractmethod
    async def detect_blockers(self, segments: list[TranscriptSegment], existing: list[dict[str, str]]) -> list[ExtractedBlocker]: ...

    @abstractmethod
    async def update_master(self, old_master: str, entities: MeetingEntities, context: list[str]) -> str: ...

    @abstractmethod
    async def chat_stream(self, messages: list[dict[str, str]], context: list[str]) -> AsyncIterator[str]: ...

    @abstractmethod
    async def redact_pii(self, text: str) -> str: ...

    async def generate_recap(self, entities: MeetingEntities, tone: str = "") -> str:
        return await self.summarize([], "bullet")


_provider: AIProvider | None = None


def get_ai_provider() -> AIProvider:
    global _provider
    if _provider is not None:
        return _provider

    settings = get_settings()
    if settings.ai_provider == "groq":
        from app.ai.groq_provider import GroqProvider
        _provider = GroqProvider()
    elif settings.ai_provider == "gemini":
        from app.ai.gemini_provider import GeminiProvider
        _provider = GeminiProvider()
    else:
        raise ValueError(f"Unknown AI provider: {settings.ai_provider}")

    print(f"[AI] Provider: {_provider.name}")
    return _provider
