"""Groq-powered AI provider — Llama 3.3 70B + Whisper + Gemini embeddings.

Every external AI call is timed and logged into Mongo's `ai_calls` collection
via `_log_ai_call`. Token counts are extracted best-effort from the SDK
response; extraction failures must NEVER raise. Cost is left at $0.00
because Groq's current free tier carries no per-token charge — populate
when we move to a paid provider.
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

from groq import Groq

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
    TTSError,
)
from app.config import get_settings
from app.ids import ai_call_id

log = logging.getLogger(__name__)

SMART = "llama-3.3-70b-versatile"
FAST = "llama-3.1-8b-instant"
WHISPER = "whisper-large-v3-turbo"
ORPHEUS = "canopylabs/orpheus-v1-english"

# Embedding provider — used for the `model` field on AICall rows.
EMBED_GEMINI = "gemini-embedding-001"

# Strong refs to fire-and-forget telemetry tasks so the event loop doesn't GC
# them mid-flight (ruff RUF006). Tasks self-discard on completion.
_telemetry_tasks: set[asyncio.Task[None]] = set()


def _spawn_telemetry(coro: Any) -> None:
    """Fire-and-forget an awaitable while keeping a strong reference."""
    task = asyncio.create_task(coro)
    _telemetry_tasks.add(task)
    task.add_done_callback(_telemetry_tasks.discard)


def _client() -> Groq:
    s = get_settings()
    if not s.groq_api_key:
        raise ValueError("GROQ_API_KEY required")
    return Groq(api_key=s.groq_api_key)


def _parse_json(text: str, fallback: Any = None) -> Any:
    try:
        m = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
        cleaned = m.group(1).strip() if m else text.strip()
        return json.loads(cleaned)
    except Exception:
        return fallback or {}


def _extract_usage(res: Any) -> tuple[int, int, int]:
    """Return (input_tokens, output_tokens, cached_tokens) best-effort.

    Groq chat completions return `usage.prompt_tokens` /
    `usage.completion_tokens`. Some SDK builds also expose
    `prompt_tokens_details.cached_tokens`. Newer Anthropic-style fields
    (`input_tokens` / `output_tokens`) are also tolerated. Any failure
    returns zeros — telemetry must never break the request path.
    """
    try:
        usage = getattr(res, "usage", None)
        if usage is None:
            return 0, 0, 0
        as_dict: dict[str, Any] = {}
        if hasattr(usage, "model_dump"):
            as_dict = usage.model_dump() or {}
        elif hasattr(usage, "to_dict"):
            as_dict = usage.to_dict() or {}
        else:
            as_dict = {
                k: getattr(usage, k, None)
                for k in (
                    "prompt_tokens",
                    "completion_tokens",
                    "total_tokens",
                    "input_tokens",
                    "output_tokens",
                    "prompt_tokens_details",
                )
            }
        input_tokens = int(as_dict.get("prompt_tokens") or as_dict.get("input_tokens") or 0)
        output_tokens = int(as_dict.get("completion_tokens") or as_dict.get("output_tokens") or 0)
        cached_tokens = 0
        details = as_dict.get("prompt_tokens_details")
        if isinstance(details, dict):
            cached_tokens = int(details.get("cached_tokens") or 0)
        return input_tokens, output_tokens, cached_tokens
    except Exception:
        return 0, 0, 0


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

    Cost is fixed at 0.0 — Groq's current free tier has no per-token charge.
    Failures (Mongo not connected, e.g. during unit tests) are swallowed
    after logging a warning. Telemetry must never break the caller.
    """
    try:
        # Local import: don't pull Mongo into the import graph of code paths
        # that construct the provider but never invoke it.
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


async def _chat(
    model: str,
    system: str,
    user: str,
    *,
    feature: str,
    temp: float = 0.3,
    json_mode: bool = False,
    meeting_id: str | None = None,
) -> str:
    started = time.time()
    try:
        c = _client()
        kw: dict[str, Any] = {}
        if json_mode:
            kw["response_format"] = {"type": "json_object"}
        res = c.chat.completions.create(
            model=model,
            messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
            temperature=temp,
            **kw,
        )
        latency_ms = int((time.time() - started) * 1000)
        in_tok, out_tok, cached = _extract_usage(res)
        await _log_ai_call(
            feature,
            model,
            input_tokens=in_tok,
            output_tokens=out_tok,
            cached_tokens=cached,
            latency_ms=latency_ms,
            meeting_id=meeting_id,
        )
        return res.choices[0].message.content or ""
    except Exception:
        # Dev fallback: keep pipeline running even when Groq auth is unavailable.
        latency_ms = int((time.time() - started) * 1000)
        await _log_ai_call(
            f"{feature}.error",
            model,
            latency_ms=latency_ms,
            meeting_id=meeting_id,
        )
        return "{}" if json_mode else ""


class GroqProvider(AIProvider):
    name = "groq"

    async def transcribe(
        self, audio: bytes, mime_type: str, meeting_id: str | None = None
    ) -> TranscriptResult:
        if not audio:
            # Fixture fallback
            import pathlib

            fixture_path = pathlib.Path(__file__).parent / "fixtures" / "transcript_kickoff.json"
            if fixture_path.exists():
                data = json.loads(fixture_path.read_text())
                segments = []
                for segment in data.get("segments", []):
                    segments.append(
                        TranscriptSegment(
                            id=segment.get("id", ""),
                            start_ms=segment.get("start_ms", segment.get("startMs", 0)),
                            end_ms=segment.get("end_ms", segment.get("endMs", 0)),
                            speaker=segment.get("speaker", ""),
                            text=segment.get("text", ""),
                            confidence=segment.get("confidence", 0.9),
                        )
                    )
                return TranscriptResult(
                    segments=segments,
                    language=data.get("language", "en"),
                    duration_ms=data.get("duration_ms", data.get("durationMs", 0)),
                )
            return TranscriptResult(segments=[])

        c = _client()
        import os
        import tempfile

        ext = "webm" if "webm" in mime_type else "wav"
        with tempfile.NamedTemporaryFile(suffix=f".{ext}", delete=False) as f:
            f.write(audio)
            tmp = f.name

        started = time.time()
        try:
            with open(tmp, "rb") as audio_file:
                res = c.audio.transcriptions.create(
                    file=(f"audio.{ext}", audio_file),
                    model=WHISPER,
                    response_format="verbose_json",
                    timestamp_granularities=["segment"],
                )
            latency_ms = int((time.time() - started) * 1000)
            segs: list[TranscriptSegment] = []
            for i, seg in enumerate(getattr(res, "segments", []) or []):
                segs.append(
                    TranscriptSegment(
                        start_ms=int(seg["start"] * 1000),
                        end_ms=int(seg["end"] * 1000),
                        speaker=f"Speaker {(i % 3) + 1}",
                        text=seg["text"].strip(),
                    )
                )
            # Whisper has no token usage — use audio duration (ms) as a coarse
            # workload proxy so cost dashboards can still sum it.
            duration_ms = segs[-1].end_ms if segs else 0
            await _log_ai_call(
                "transcribe",
                WHISPER,
                input_tokens=duration_ms,
                latency_ms=latency_ms,
                meeting_id=meeting_id,
            )
            return TranscriptResult(
                segments=segs,
                language=getattr(res, "language", "en") or "en",
                duration_ms=duration_ms,
            )
        finally:
            os.unlink(tmp)

    async def embed(self, texts: list[str]) -> list[list[float]]:
        # Use Gemini embeddings (free, separate quota)
        s = get_settings()
        if s.gemini_api_key:
            started = time.time()
            try:
                from google import genai

                client = genai.Client(api_key=s.gemini_api_key)
                res = client.models.embed_content(
                    model="gemini-embedding-001",
                    contents=[{"parts": [{"text": t}]} for t in texts],
                    config={"task_type": "RETRIEVAL_DOCUMENT", "output_dimensionality": 768},
                )
                vecs: list[list[float]] = []
                for e in res.embeddings or []:
                    v = list(e.values or [])
                    norm = math.sqrt(sum(x * x for x in v))
                    vecs.append([x / norm for x in v] if norm > 0 else v)
                latency_ms = int((time.time() - started) * 1000)
                # Gemini REST API doesn't surface a token count for embeds —
                # estimate from characters (~4 chars/token rule of thumb).
                total_chars = sum(len(t) for t in texts)
                await _log_ai_call(
                    "embed",
                    EMBED_GEMINI,
                    input_tokens=total_chars // 4,
                    latency_ms=latency_ms,
                )
                return vecs
            except Exception as exc:
                latency_ms = int((time.time() - started) * 1000)
                await _log_ai_call(
                    "embed.error",
                    EMBED_GEMINI,
                    latency_ms=latency_ms,
                )
                log.warning("Gemini embedding failed, falling back to hash: %s", exc)

        # Fallback: hash-based embeddings (no external call → no telemetry).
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

    async def extract_decisions(self, segments: list[TranscriptSegment]) -> list[ExtractedDecision]:
        raw = await _chat(
            SMART,
            "Extract structured JSON.",
            prompts.extract_decisions(segments),
            json_mode=True,
            temp=0,
            feature="extract_decisions",
        )
        data = _parse_json(raw, {"decisions": []})
        out: list[ExtractedDecision] = []
        for d in data.get("decisions", []):
            out.append(
                ExtractedDecision(
                    statement=d.get("statement", ""),
                    rationale=d.get("rationale", ""),
                    dissenters=d.get("dissenters", []),
                    citations=[
                        Citation(
                            segment_id=c.get("segmentId", c.get("segment_id", "")),
                            start_ms=c.get("startMs", c.get("start_ms", 0)),
                            end_ms=c.get("endMs", c.get("end_ms", 0)),
                        )
                        for c in d.get("citations", [])
                    ],
                    confidence=d.get("confidence", 0.8),
                )
            )
        return out

    async def extract_action_items(
        self, segments: list[TranscriptSegment], speakers: list[str]
    ) -> list[ExtractedActionItem]:
        raw = await _chat(
            SMART,
            "Extract structured JSON.",
            prompts.extract_action_items(segments, speakers),
            json_mode=True,
            temp=0,
            feature="extract_action_items",
        )
        data = _parse_json(raw, {"actionItems": []})
        out: list[ExtractedActionItem] = []
        for a in data.get("actionItems", []):
            ev = a.get("evidence", {})
            out.append(
                ExtractedActionItem(
                    title=a.get("title", ""),
                    owner_speaker=a.get("ownerSpeaker", ""),
                    due_date=a.get("dueDate", ""),
                    priority=a.get("priority", "medium"),
                    evidence_quote=ev.get("quote", ""),
                    evidence_segment_id=ev.get("segmentId", ""),
                    evidence_start_ms=ev.get("startMs", 0),
                    confidence=a.get("confidence", 0.8),
                )
            )
        return out

    async def extract_highlights(self, segments: list[TranscriptSegment]) -> list[ExtractedHighlight]:
        raw = await _chat(
            SMART,
            "Extract structured JSON.",
            prompts.extract_highlights(segments),
            json_mode=True,
            temp=0,
            feature="extract_highlights",
        )
        data = _parse_json(raw, {"highlights": []})
        return [
            ExtractedHighlight(
                start_ms=h.get("startMs", h.get("start_ms", 0)),
                end_ms=h.get("endMs", h.get("end_ms", 0)),
                label=h.get("label", ""),
                rationale=h.get("rationale", ""),
            )
            for h in data.get("highlights", [])
        ]

    async def classify_topics(self, segments: list[TranscriptSegment]) -> list[str]:
        raw = await _chat(
            FAST,
            "Classify topics. Return JSON.",
            prompts.classify_topics(segments),
            json_mode=True,
            temp=0,
            feature="classify_topics",
        )
        data = _parse_json(raw, {"topics": []})
        return data.get("topics", [])

    async def summarize(self, segments: list[TranscriptSegment], flavor: str) -> str:
        out = await _chat(
            FAST,
            "Summarize meetings.",
            prompts.summarize(segments, flavor),
            temp=0.3,
            feature="summarize",
        )
        if out.strip():
            return out
        if flavor == "short":
            return "Summary unavailable (AI key missing)."
        return "\n".join(f"- {s.text}" for s in segments[:8]) or "Summary unavailable (AI key missing)."

    async def detect_changes(self, current: MeetingEntities, prior: list[MeetingEntities]) -> list[DetectedChange]:
        if not prior:
            return []
        raw = await _chat(
            SMART,
            "Detect changes. Return JSON.",
            prompts.detect_changes(
                json.dumps(current.__dict__, default=str),
                [json.dumps(p.__dict__, default=str) for p in prior],
            ),
            json_mode=True,
            temp=0,
            feature="detect_changes",
        )
        data = _parse_json(raw, {"changes": []})
        return [DetectedChange(**c) for c in data.get("changes", [])]

    async def detect_blockers(
        self, segments: list[TranscriptSegment], existing: list[dict[str, str]]
    ) -> list[ExtractedBlocker]:
        raw = await _chat(
            FAST,
            "Detect blockers. Return JSON.",
            prompts.detect_blockers(segments, existing),
            json_mode=True,
            temp=0,
            feature="detect_blockers",
        )
        data = _parse_json(raw, {"blockers": []})
        out: list[ExtractedBlocker] = []
        for b in data.get("blockers", []):
            out.append(
                ExtractedBlocker(
                    description=b.get("description", ""),
                    owner=b.get("owner", ""),
                    is_new=b.get("isNew", True),
                    existing_blocker_id=b.get("existingBlockerId", ""),
                )
            )
        return out

    async def update_master(self, old_master: str, entities: MeetingEntities, context: list[str]) -> str:
        out = await _chat(
            SMART,
            "Maintain project docs.",
            prompts.update_master(old_master, json.dumps(entities.__dict__, default=str), context),
            temp=0.3,
            feature="update_master",
        )
        if out.strip():
            return out
        return old_master or entities.summary or "Master document unavailable (AI key missing)."

    async def chat_stream(self, messages: list[dict[str, str]], context: list[str]) -> AsyncIterator[str]:
        started = time.time()
        sys_msg = (
            "You are Summit, an AI meeting assistant. Use context to answer with citations [seg:id].\n\nContext:\n"
            + chr(10).join(context)
        )
        # Streaming responses don't surface a final `usage` object, so we
        # log a coarse char-based proxy after the stream completes.
        input_chars = len(sys_msg) + sum(len(m.get("content", "")) for m in messages)
        output_chars = 0
        try:
            c = _client()
            stream = c.chat.completions.create(
                model=SMART,
                messages=[{"role": "system", "content": sys_msg}, *messages],
                temperature=0.7,
                stream=True,
            )
            for chunk in stream:
                text = chunk.choices[0].delta.content
                if text:
                    output_chars += len(text)
                    yield text
        except Exception:
            fallback = "AI response unavailable (invalid API key)."
            output_chars += len(fallback)
            yield fallback
        finally:
            latency_ms = int((time.time() - started) * 1000)
            # Fire-and-forget telemetry — don't block the streaming consumer.
            _spawn_telemetry(
                _log_ai_call(
                    "chat_stream",
                    SMART,
                    input_tokens=input_chars // 4,
                    output_tokens=output_chars // 4,
                    latency_ms=latency_ms,
                )
            )

    async def redact_pii(self, text: str) -> str:
        import re as _re

        redacted = text
        redacted = _re.sub(r"\b[\w.+-]+@[\w-]+\.[\w.]+\b", "<EMAIL>", redacted)
        redacted = _re.sub(r"\b\d{3}[-.]?\d{3}[-.]?\d{4}\b", "<PHONE>", redacted)
        redacted = _re.sub(r"\b\d{3}-\d{2}-\d{4}\b", "<SSN>", redacted)
        return redacted

    async def synthesize(
        self, text: str, voice: str = "troy", meeting_id: str | None = None
    ) -> bytes:
        """Synthesize speech via Groq Orpheus TTS. Returns WAV bytes."""
        cleaned = (text or "").strip()
        if not cleaned:
            raise TTSError("Cannot synthesize empty text")

        started = time.time()
        try:
            c = _client()
            # Groq SDK >=0.15 exposes `audio.speech.create`. The SDK returns
            # an httpx response wrapper; both `.read()` (bytes) and `.content`
            # are commonly supported. Prefer `.read()` for streaming-safe
            # consumption and fall back to `.content` for older builds.
            res = c.audio.speech.create(
                model=ORPHEUS,
                voice=voice,
                input=cleaned,
                response_format="wav",
            )
            read_fn = getattr(res, "read", None)
            audio: bytes | None = None
            if callable(read_fn):
                maybe = read_fn()
                if isinstance(maybe, bytes):
                    audio = maybe
            if audio is None:
                content = getattr(res, "content", None)
                if isinstance(content, bytes):
                    audio = content
            if audio is None:
                raise TTSError("Groq TTS returned no audio bytes")

            latency_ms = int((time.time() - started) * 1000)
            await _log_ai_call(
                "synthesize",
                ORPHEUS,
                input_tokens=len(cleaned),  # char count proxy for TTS workload
                latency_ms=latency_ms,
                meeting_id=meeting_id,
            )
            return audio
        except TTSError:
            await _log_ai_call(
                "synthesize.error",
                ORPHEUS,
                latency_ms=int((time.time() - started) * 1000),
                meeting_id=meeting_id,
            )
            raise
        except Exception as exc:  # pragma: no cover — network / auth errors
            await _log_ai_call(
                "synthesize.error",
                ORPHEUS,
                latency_ms=int((time.time() - started) * 1000),
                meeting_id=meeting_id,
            )
            raise TTSError(f"Groq TTS failed: {exc}") from exc
