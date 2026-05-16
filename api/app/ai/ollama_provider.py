"""Ollama-powered AI provider — self-hosted chat + embeddings.

This provider handles the *text* side of the pipeline:
  • chat_stream / summarize / extract_* / classify_topics / detect_*
  • update_master / embed / redact_pii

It does NOT implement `transcribe` (Whisper STT) or `synthesize` (Orpheus TTS).
Those raise :class:`NotImplementedError` so the hybrid wrapper routes them to
Groq.

Every external call is timed and logged via `_log_ai_call` so the cost
dashboard sums Ollama latency alongside Groq.  Cost is fixed at $0.00 —
self-hosted compute is free at the per-call level.

JSON parsing errors are caught, logged, and the corresponding extractor
returns an empty list (never crashes the caller).
"""

from __future__ import annotations

import asyncio
import json
import logging
import math
import re
import time
from collections.abc import AsyncIterator
from typing import Any

from ollama import AsyncClient

from app.ai import prompts
from app.ai.provider import (
    AIProvider,
    Citation,
    DetectedChange,
    ExtractedActionItem,
    ExtractedBlocker,
    ExtractedDecision,
    ExtractedHighlight,
    MeetingEntities,
    TranscriptResult,
    TranscriptSegment,
)
from app.config import get_settings
from app.ids import ai_call_id

log = logging.getLogger(__name__)

# Strong refs to fire-and-forget telemetry tasks so the event loop doesn't GC
# them mid-flight (ruff RUF006). Tasks self-discard on completion.
_telemetry_tasks: set[asyncio.Task[None]] = set()


def _spawn_telemetry(coro: Any) -> None:
    """Fire-and-forget an awaitable while keeping a strong reference."""
    task = asyncio.create_task(coro)
    _telemetry_tasks.add(task)
    task.add_done_callback(_telemetry_tasks.discard)


def _parse_json(text: str, fallback: Any = None) -> Any:
    """Tolerant JSON extraction — strip ```json fences, fall back on errors."""
    try:
        match = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
        cleaned = match.group(1).strip() if match else text.strip()
        return json.loads(cleaned)
    except Exception as exc:
        log.warning("ollama JSON parse failed: %s; raw=%s", exc, text[:200])
        return fallback if fallback is not None else {}


async def _log_ai_call(
    feature: str,
    model: str,
    *,
    input_tokens: int = 0,
    output_tokens: int = 0,
    cached_tokens: int = 0,
    latency_ms: int = 0,
    meeting_id: str | None = None,
) -> None:
    """Persist a single AI invocation into the `ai_calls` collection.

    Self-hosted Ollama is free at the per-call level so `cost_usd` is 0.
    Failures (Mongo not connected during unit tests, e.g.) are swallowed
    after logging a warning — telemetry must never break the caller.
    """
    try:
        from app.db.models import AICall
        from app.db.mongo import get_db

        doc = AICall(
            _id=ai_call_id(),
            feature=feature,
            model=model,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            cached_tokens=cached_tokens,
            cost_usd=0.0,
            latency_ms=latency_ms,
            meeting_id=meeting_id,
        )
        db = get_db()
        await db.ai_calls.insert_one(doc.model_dump(by_alias=True))
    except Exception as exc:
        log.warning("ai_calls insert failed for feature=%s: %s", feature, exc)


def _extract_ollama_tokens(res: Any) -> tuple[int, int]:
    """Pull (input, output) token counts from an Ollama chat response.

    Ollama responses include `prompt_eval_count` (input) and `eval_count`
    (output). Both are optional — return zeros on any failure.
    """
    try:
        if isinstance(res, dict):
            return int(res.get("prompt_eval_count") or 0), int(res.get("eval_count") or 0)
        return (
            int(getattr(res, "prompt_eval_count", 0) or 0),
            int(getattr(res, "eval_count", 0) or 0),
        )
    except Exception:
        return 0, 0


def _msg_content(msg: Any) -> str:
    """Extract message content from an Ollama response (dict or object)."""
    if isinstance(msg, dict):
        return str(msg.get("content") or "")
    content = getattr(msg, "content", None)
    return str(content) if content is not None else ""


class OllamaProvider(AIProvider):
    """Self-hosted Ollama provider — chat + embeddings only.

    `transcribe` and `synthesize` are deliberately unimplemented. The
    :class:`HybridProvider` routes those to Groq.
    """

    name = "ollama"

    def __init__(self) -> None:
        settings = get_settings()
        self._base_url: str = settings.ollama_base_url
        self._chat_model: str = settings.ollama_chat_model
        self._embed_model: str = settings.ollama_embed_model
        self._client: AsyncClient = AsyncClient(host=self._base_url)

    # ── core chat helper ─────────────────────────────────────────────

    async def _chat(
        self,
        system: str,
        user: str,
        *,
        feature: str,
        temperature: float = 0.3,
        json_mode: bool = False,
        meeting_id: str | None = None,
    ) -> str:
        """Single non-streaming chat call. Returns assistant content string."""
        started = time.time()
        kwargs: dict[str, Any] = {
            "model": self._chat_model,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            "options": {"temperature": temperature},
            "stream": False,
        }
        if json_mode:
            kwargs["format"] = "json"
        try:
            res = await self._client.chat(**kwargs)
            latency_ms = int((time.time() - started) * 1000)
            in_tok, out_tok = _extract_ollama_tokens(res)
            await _log_ai_call(
                feature,
                self._chat_model,
                input_tokens=in_tok,
                output_tokens=out_tok,
                latency_ms=latency_ms,
                meeting_id=meeting_id,
            )
            msg = res.get("message") if isinstance(res, dict) else getattr(res, "message", None)
            return _msg_content(msg)
        except Exception as exc:
            latency_ms = int((time.time() - started) * 1000)
            log.warning("ollama chat failed (feature=%s): %s", feature, exc)
            await _log_ai_call(
                f"{feature}.error",
                self._chat_model,
                latency_ms=latency_ms,
                meeting_id=meeting_id,
            )
            return "{}" if json_mode else ""

    # ── audio (NOT IMPLEMENTED — route to Groq via HybridProvider) ───

    async def transcribe(
        self, audio: bytes, mime_type: str, meeting_id: str | None = None
    ) -> TranscriptResult:
        raise NotImplementedError(
            "OllamaProvider does not support transcription. Use HybridProvider "
            "(AI_PROVIDER=hybrid) to route STT to Groq Whisper."
        )

    async def synthesize(
        self, text: str, voice: str = "troy", meeting_id: str | None = None
    ) -> bytes:
        raise NotImplementedError(
            "OllamaProvider does not support speech synthesis. Use HybridProvider "
            "(AI_PROVIDER=hybrid) to route TTS to Groq Orpheus."
        )

    # ── embeddings ───────────────────────────────────────────────────

    async def embed(self, texts: list[str]) -> list[list[float]]:
        """L2-normalized embeddings from `nomic-embed-text` (or configured)."""
        if not texts:
            return []
        started = time.time()
        vectors: list[list[float]] = []
        try:
            for text in texts:
                res = await self._client.embeddings(model=self._embed_model, prompt=text)
                raw = res.get("embedding") if isinstance(res, dict) else getattr(res, "embedding", None)
                values = [float(x) for x in (raw or [])]
                norm = math.sqrt(sum(x * x for x in values))
                vectors.append([x / norm for x in values] if norm > 0 else values)
            latency_ms = int((time.time() - started) * 1000)
            # Ollama embeddings don't return token counts — approximate
            # workload from total chars (≈4 chars/token).
            total_chars = sum(len(t) for t in texts)
            await _log_ai_call(
                "embed",
                self._embed_model,
                input_tokens=total_chars // 4,
                latency_ms=latency_ms,
            )
            return vectors
        except Exception as exc:
            latency_ms = int((time.time() - started) * 1000)
            log.warning("ollama embed failed: %s", exc)
            await _log_ai_call(
                "embed.error",
                self._embed_model,
                latency_ms=latency_ms,
            )
            # Hash-based fallback so the pipeline keeps working in dev.
            dim = 768
            result: list[list[float]] = []
            for text in texts:
                vec = [0.0] * dim
                for word in text.lower().split():
                    h = hash(word) % dim
                    vec[h] += 1.0
                norm = math.sqrt(sum(x * x for x in vec))
                result.append([x / norm for x in vec] if norm > 0 else vec)
            return result

    # ── structured extractors ────────────────────────────────────────

    async def extract_decisions(self, segments: list[TranscriptSegment]) -> list[ExtractedDecision]:
        raw = await self._chat(
            "Extract structured JSON.",
            prompts.extract_decisions(segments),
            feature="extract_decisions",
            temperature=0,
            json_mode=True,
        )
        data = _parse_json(raw, {"decisions": []})
        if not isinstance(data, dict):
            return []
        out: list[ExtractedDecision] = []
        for d in data.get("decisions", []) or []:
            if not isinstance(d, dict):
                continue
            citations = []
            for c in d.get("citations", []) or []:
                if not isinstance(c, dict):
                    continue
                citations.append(
                    Citation(
                        segment_id=str(c.get("segmentId") or c.get("segment_id") or ""),
                        start_ms=int(c.get("startMs") or c.get("start_ms") or 0),
                        end_ms=int(c.get("endMs") or c.get("end_ms") or 0),
                    )
                )
            out.append(
                ExtractedDecision(
                    statement=str(d.get("statement") or ""),
                    rationale=str(d.get("rationale") or ""),
                    dissenters=list(d.get("dissenters") or []),
                    citations=citations,
                    confidence=float(d.get("confidence") or 0.8),
                )
            )
        return out

    async def extract_action_items(
        self, segments: list[TranscriptSegment], speakers: list[str]
    ) -> list[ExtractedActionItem]:
        raw = await self._chat(
            "Extract structured JSON.",
            prompts.extract_action_items(segments, speakers),
            feature="extract_action_items",
            temperature=0,
            json_mode=True,
        )
        data = _parse_json(raw, {"actionItems": []})
        if not isinstance(data, dict):
            return []
        out: list[ExtractedActionItem] = []
        for a in data.get("actionItems", []) or []:
            if not isinstance(a, dict):
                continue
            ev = a.get("evidence") or {}
            if not isinstance(ev, dict):
                ev = {}
            out.append(
                ExtractedActionItem(
                    title=str(a.get("title") or ""),
                    owner_speaker=str(a.get("ownerSpeaker") or ""),
                    due_date=str(a.get("dueDate") or ""),
                    priority=str(a.get("priority") or "medium"),
                    evidence_quote=str(ev.get("quote") or ""),
                    evidence_segment_id=str(ev.get("segmentId") or ""),
                    evidence_start_ms=int(ev.get("startMs") or 0),
                    confidence=float(a.get("confidence") or 0.8),
                )
            )
        return out

    async def extract_highlights(self, segments: list[TranscriptSegment]) -> list[ExtractedHighlight]:
        raw = await self._chat(
            "Extract structured JSON.",
            prompts.extract_highlights(segments),
            feature="extract_highlights",
            temperature=0,
            json_mode=True,
        )
        data = _parse_json(raw, {"highlights": []})
        if not isinstance(data, dict):
            return []
        out: list[ExtractedHighlight] = []
        for h in data.get("highlights", []) or []:
            if not isinstance(h, dict):
                continue
            out.append(
                ExtractedHighlight(
                    start_ms=int(h.get("startMs") or h.get("start_ms") or 0),
                    end_ms=int(h.get("endMs") or h.get("end_ms") or 0),
                    label=str(h.get("label") or ""),
                    rationale=str(h.get("rationale") or ""),
                )
            )
        return out

    async def classify_topics(self, segments: list[TranscriptSegment]) -> list[str]:
        raw = await self._chat(
            "Classify topics. Return JSON.",
            prompts.classify_topics(segments),
            feature="classify_topics",
            temperature=0,
            json_mode=True,
        )
        data = _parse_json(raw, {"topics": []})
        if not isinstance(data, dict):
            return []
        topics = data.get("topics") or []
        return [str(t) for t in topics if t]

    async def summarize(self, segments: list[TranscriptSegment], flavor: str) -> str:
        out = await self._chat(
            "Summarize meetings.",
            prompts.summarize(segments, flavor),
            feature="summarize",
            temperature=0.3,
        )
        if out.strip():
            return out
        if flavor == "short":
            return "Summary unavailable (Ollama unreachable)."
        return "\n".join(f"- {s.text}" for s in segments[:8]) or "Summary unavailable (Ollama unreachable)."

    async def detect_changes(
        self, current: MeetingEntities, prior: list[MeetingEntities]
    ) -> list[DetectedChange]:
        if not prior:
            return []
        raw = await self._chat(
            "Detect changes. Return JSON.",
            prompts.detect_changes(
                json.dumps(current.__dict__, default=str),
                [json.dumps(p.__dict__, default=str) for p in prior],
            ),
            feature="detect_changes",
            temperature=0,
            json_mode=True,
        )
        data = _parse_json(raw, {"changes": []})
        if not isinstance(data, dict):
            return []
        out: list[DetectedChange] = []
        for c in data.get("changes", []) or []:
            if not isinstance(c, dict):
                continue
            try:
                out.append(
                    DetectedChange(
                        kind=str(c.get("kind") or ""),
                        entity_type=str(c.get("entity_type") or c.get("entityType") or ""),
                        entity_id=str(c.get("entity_id") or c.get("entityId") or ""),
                        description=str(c.get("description") or ""),
                        before_snapshot=str(c.get("before_snapshot") or c.get("beforeSnapshot") or ""),
                        after_snapshot=str(c.get("after_snapshot") or c.get("afterSnapshot") or ""),
                    )
                )
            except Exception as exc:
                log.warning("ollama detect_changes row skipped: %s", exc)
                continue
        return out

    async def detect_blockers(
        self, segments: list[TranscriptSegment], existing: list[dict[str, str]]
    ) -> list[ExtractedBlocker]:
        raw = await self._chat(
            "Detect blockers. Return JSON.",
            prompts.detect_blockers(segments, existing),
            feature="detect_blockers",
            temperature=0,
            json_mode=True,
        )
        data = _parse_json(raw, {"blockers": []})
        if not isinstance(data, dict):
            return []
        out: list[ExtractedBlocker] = []
        for b in data.get("blockers", []) or []:
            if not isinstance(b, dict):
                continue
            out.append(
                ExtractedBlocker(
                    description=str(b.get("description") or ""),
                    owner=str(b.get("owner") or ""),
                    is_new=bool(b.get("isNew") if "isNew" in b else b.get("is_new", True)),
                    existing_blocker_id=str(b.get("existingBlockerId") or b.get("existing_blocker_id") or ""),
                )
            )
        return out

    async def update_master(
        self, old_master: str, entities: MeetingEntities, context: list[str]
    ) -> str:
        out = await self._chat(
            "Maintain project docs.",
            prompts.update_master(old_master, json.dumps(entities.__dict__, default=str), context),
            feature="update_master",
            temperature=0.3,
        )
        if out.strip():
            return out
        return old_master or entities.summary or "Master document unavailable (Ollama unreachable)."

    async def chat_stream(
        self, messages: list[dict[str, str]], context: list[str]
    ) -> AsyncIterator[str]:
        """Streaming chat — yields content chunks as they arrive from Ollama."""
        started = time.time()
        sys_msg = (
            "You are Summit, an AI meeting assistant. Use context to answer with citations [seg:id].\n\nContext:\n"
            + "\n".join(context)
        )
        input_chars = len(sys_msg) + sum(len(m.get("content", "")) for m in messages)
        output_chars = 0
        try:
            stream = await self._client.chat(
                model=self._chat_model,
                messages=[{"role": "system", "content": sys_msg}, *messages],
                options={"temperature": 0.7},
                stream=True,
            )
            async for chunk in stream:
                msg = chunk.get("message") if isinstance(chunk, dict) else getattr(chunk, "message", None)
                text = _msg_content(msg)
                if text:
                    output_chars += len(text)
                    yield text
        except Exception as exc:
            log.warning("ollama chat_stream failed: %s", exc)
            fallback = "AI response unavailable (Ollama unreachable)."
            output_chars += len(fallback)
            yield fallback
        finally:
            latency_ms = int((time.time() - started) * 1000)
            _spawn_telemetry(
                _log_ai_call(
                    "chat_stream",
                    self._chat_model,
                    input_tokens=input_chars // 4,
                    output_tokens=output_chars // 4,
                    latency_ms=latency_ms,
                )
            )

    async def redact_pii(self, text: str) -> str:
        """Regex-based PII redaction. Mirrors the Groq implementation."""
        redacted = text
        redacted = re.sub(r"\b[\w.+-]+@[\w-]+\.[\w.]+\b", "<EMAIL>", redacted)
        redacted = re.sub(r"\b\d{3}[-.]?\d{3}[-.]?\d{4}\b", "<PHONE>", redacted)
        redacted = re.sub(r"\b\d{3}-\d{2}-\d{4}\b", "<SSN>", redacted)
        return redacted
