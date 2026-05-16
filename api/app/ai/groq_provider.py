"""Groq-powered AI provider — Llama 3.3 70B + Whisper + Gemini embeddings."""

from __future__ import annotations

import json
import math
import re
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
)
from app.config import get_settings

SMART = "llama-3.3-70b-versatile"
FAST = "llama-3.1-8b-instant"
WHISPER = "whisper-large-v3-turbo"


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


async def _chat(model: str, system: str, user: str, *, temp: float = 0.3, json_mode: bool = False) -> str:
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
        return res.choices[0].message.content or ""
    except Exception:
        # Dev fallback: keep pipeline running even when Groq auth is unavailable.
        return "{}" if json_mode else ""


class GroqProvider(AIProvider):
    name = "groq"

    async def transcribe(self, audio: bytes, mime_type: str) -> TranscriptResult:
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

        try:
            with open(tmp, "rb") as audio_file:
                res = c.audio.transcriptions.create(
                    file=(f"audio.{ext}", audio_file),
                    model=WHISPER,
                    response_format="verbose_json",
                    timestamp_granularities=["segment"],
                )
            segs = []
            for i, seg in enumerate(getattr(res, "segments", []) or []):
                segs.append(
                    TranscriptSegment(
                        start_ms=int(seg["start"] * 1000),
                        end_ms=int(seg["end"] * 1000),
                        speaker=f"Speaker {(i % 3) + 1}",
                        text=seg["text"].strip(),
                    )
                )
            return TranscriptResult(
                segments=segs,
                language=getattr(res, "language", "en") or "en",
                duration_ms=segs[-1].end_ms if segs else 0,
            )
        finally:
            os.unlink(tmp)

    async def embed(self, texts: list[str]) -> list[list[float]]:
        # Use Gemini embeddings (free, separate quota)
        s = get_settings()
        if s.gemini_api_key:
            try:
                from google import genai

                client = genai.Client(api_key=s.gemini_api_key)
                res = client.models.embed_content(
                    model="gemini-embedding-001",
                    contents=[{"parts": [{"text": t}]} for t in texts],
                    config={"task_type": "RETRIEVAL_DOCUMENT", "output_dimensionality": 768},
                )
                vecs = []
                for e in res.embeddings or []:
                    v = list(e.values or [])
                    norm = math.sqrt(sum(x * x for x in v))
                    vecs.append([x / norm for x in v] if norm > 0 else v)
                return vecs
            except Exception:
                pass

        # Fallback: hash-based embeddings
        dim = 768
        result = []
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
        )
        data = _parse_json(raw, {"decisions": []})
        out = []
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
        )
        data = _parse_json(raw, {"actionItems": []})
        out = []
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
        )
        data = _parse_json(raw, {"topics": []})
        return data.get("topics", [])

    async def summarize(self, segments: list[TranscriptSegment], flavor: str) -> str:
        out = await _chat(FAST, "Summarize meetings.", prompts.summarize(segments, flavor), temp=0.3)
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
        )
        data = _parse_json(raw, {"blockers": []})
        out = []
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
        )
        if out.strip():
            return out
        return old_master or entities.summary or "Master document unavailable (AI key missing)."

    async def chat_stream(self, messages: list[dict[str, str]], context: list[str]) -> AsyncIterator[str]:
        try:
            c = _client()
            sys_msg = f"You are Summit, an AI meeting assistant. Use context to answer with citations [seg:id].\n\nContext:\n{chr(10).join(context)}"
            stream = c.chat.completions.create(
                model=SMART,
                messages=[{"role": "system", "content": sys_msg}, *messages],
                temperature=0.7,
                stream=True,
            )
            for chunk in stream:
                text = chunk.choices[0].delta.content
                if text:
                    yield text
        except Exception:
            fallback = "AI response unavailable (invalid API key)."
            yield fallback

    async def redact_pii(self, text: str) -> str:
        import re as _re

        redacted = text
        redacted = _re.sub(r"\b[\w.+-]+@[\w-]+\.[\w.]+\b", "<EMAIL>", redacted)
        redacted = _re.sub(r"\b\d{3}[-.]?\d{3}[-.]?\d{4}\b", "<PHONE>", redacted)
        redacted = _re.sub(r"\b\d{3}-\d{2}-\d{4}\b", "<SSN>", redacted)
        return redacted
