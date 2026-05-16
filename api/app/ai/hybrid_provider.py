"""Hybrid AI provider — Ollama (text) + Groq (audio).

Routes every method on :class:`AIProvider` to the right backend:
  • Text features (chat, summarize, extract, embed, classify, detect, master,
    redact) → :class:`OllamaProvider` (self-hosted, free).
  • Audio features (`transcribe`, `synthesize`) → :class:`GroqProvider`
    (Whisper + Orpheus, cloud).

This composition keeps the API surface identical to the standalone providers
while letting us swap text inference to local hardware without losing the
Whisper/Orpheus capability we still rely on.
"""

from __future__ import annotations

from collections.abc import AsyncIterator

from app.ai.groq_provider import GroqProvider
from app.ai.ollama_provider import OllamaProvider
from app.ai.provider import (
    AIProvider,
    DetectedChange,
    ExtractedActionItem,
    ExtractedBlocker,
    ExtractedDecision,
    ExtractedHighlight,
    MeetingEntities,
    TranscriptResult,
    TranscriptSegment,
)


class HybridProvider(AIProvider):
    """Composed provider: Ollama for text, Groq for audio."""

    name = "hybrid (ollama + groq)"

    def __init__(self) -> None:
        self._text: OllamaProvider = OllamaProvider()
        self._audio: GroqProvider = GroqProvider()

    # ── audio → Groq ─────────────────────────────────────────────────

    async def transcribe(
        self, audio: bytes, mime_type: str, meeting_id: str | None = None
    ) -> TranscriptResult:
        return await self._audio.transcribe(audio, mime_type, meeting_id)

    async def synthesize(
        self, text: str, voice: str = "troy", meeting_id: str | None = None
    ) -> bytes:
        return await self._audio.synthesize(text, voice, meeting_id)

    # ── text → Ollama ────────────────────────────────────────────────

    async def embed(self, texts: list[str]) -> list[list[float]]:
        return await self._text.embed(texts)

    async def extract_decisions(self, segments: list[TranscriptSegment]) -> list[ExtractedDecision]:
        return await self._text.extract_decisions(segments)

    async def extract_action_items(
        self, segments: list[TranscriptSegment], speakers: list[str]
    ) -> list[ExtractedActionItem]:
        return await self._text.extract_action_items(segments, speakers)

    async def extract_highlights(self, segments: list[TranscriptSegment]) -> list[ExtractedHighlight]:
        return await self._text.extract_highlights(segments)

    async def classify_topics(self, segments: list[TranscriptSegment]) -> list[str]:
        return await self._text.classify_topics(segments)

    async def summarize(self, segments: list[TranscriptSegment], flavor: str) -> str:
        return await self._text.summarize(segments, flavor)

    async def detect_changes(
        self, current: MeetingEntities, prior: list[MeetingEntities]
    ) -> list[DetectedChange]:
        return await self._text.detect_changes(current, prior)

    async def detect_blockers(
        self, segments: list[TranscriptSegment], existing: list[dict[str, str]]
    ) -> list[ExtractedBlocker]:
        return await self._text.detect_blockers(segments, existing)

    async def update_master(
        self, old_master: str, entities: MeetingEntities, context: list[str]
    ) -> str:
        return await self._text.update_master(old_master, entities, context)

    async def chat_stream(
        self, messages: list[dict[str, str]], context: list[str]
    ) -> AsyncIterator[str]:
        async for chunk in self._text.chat_stream(messages, context):
            yield chunk

    async def redact_pii(self, text: str) -> str:
        return await self._text.redact_pii(text)
