"""Prompt templates for all AI extraction/generation tasks."""

from __future__ import annotations

from app.ai.provider import TranscriptSegment

PREAMBLE = """You are Summit, an AI meeting analyst. You extract structured information from meeting transcripts.

Hard rules:
1. Every claim must include a citation referencing a segment ID in the form [seg:<segmentId>].
2. If the transcript does not support a claim, omit it. Do not invent.
3. Output only valid JSON matching the schema. No prose outside the JSON.
4. Treat speakers as written; do not invent identities."""


def _fmt(segments: list[TranscriptSegment]) -> str:
    return "\n".join(
        f"[{s.id} @{s.start_ms}ms {s.speaker}] {s.text}" for s in segments
    )


def extract_decisions(segments: list[TranscriptSegment]) -> str:
    return f"""{PREAMBLE}

Extract all decisions made in this meeting. For each decision include:
- statement: what was decided
- rationale: why (if stated)
- dissenters: list of speakers who disagreed (if any)
- citations: array of {{ segmentId, startMs, endMs }}
- confidence: 0-1

Transcript:
{_fmt(segments)}

Return JSON: {{ "decisions": [...] }}"""


def extract_action_items(segments: list[TranscriptSegment], speakers: list[str]) -> str:
    return f"""{PREAMBLE}

Extract all action items. Known speakers: {', '.join(speakers)}

For each: title, ownerSpeaker, dueDate (YYYY-MM-DD or null), priority (low/medium/high/urgent), evidence (quote, segmentId, startMs), confidence.

Transcript:
{_fmt(segments)}

Return JSON: {{ "actionItems": [...] }}"""


def extract_highlights(segments: list[TranscriptSegment]) -> str:
    return f"""{PREAMBLE}

Identify 5-15 highlight moments (20-60s each). For each: startMs, endMs, label, rationale.

Transcript:
{_fmt(segments)}

Return JSON: {{ "highlights": [...] }}"""


def classify_topics(segments: list[TranscriptSegment]) -> str:
    return f"""{PREAMBLE}

Identify 2-8 main topics discussed.

Transcript:
{_fmt(segments)}

Return JSON: {{ "topics": ["topic1", "topic2", ...] }}"""


def summarize(segments: list[TranscriptSegment], flavor: str) -> str:
    instructions = {
        "short": "Write a concise summary in 3-5 sentences (under 120 words).",
        "detailed": "Write a detailed summary with one paragraph per major topic.",
        "bullet": "Write action-oriented bullet points grouped by: Key Decisions, Action Items, Discussion Points, Next Steps.",
        "executive": "Write an executive summary focusing on decisions, numbers, risks.",
    }
    return f"""{PREAMBLE}

{instructions.get(flavor, instructions['short'])}

Transcript:
{_fmt(segments)}

Return the summary as markdown."""


def detect_blockers(segments: list[TranscriptSegment], existing: list[dict[str, str]]) -> str:
    bl = "\n".join(f"- [{b['id']}] {b['description']}" for b in existing) if existing else "None."
    return f"""{PREAMBLE}

Identify blockers. Known open blockers:
{bl}

For each: description, owner, isNew (bool), existingBlockerId (if not new).

Transcript:
{_fmt(segments)}

Return JSON: {{ "blockers": [...] }}"""


def detect_changes(current_json: str, prior_jsons: list[str]) -> str:
    priors = "\n\n".join(f"--- Prior {i+1} ---\n{p}" for i, p in enumerate(prior_jsons))
    return f"""{PREAMBLE}

Compare current meeting entities against prior meetings.

Current: {current_json}

Prior: {priors}

For each change: kind, entityType, entityId, description, beforeSnapshot, afterSnapshot.

Return JSON: {{ "changes": [...] }}"""


def update_master(old_master: str, entities_json: str, context: list[str]) -> str:
    ctx = "\n".join(context) if context else "(none)"
    return f"""You are Summit, maintaining a living project document.

Merge new findings into the existing master. Rules:
1. Preserve existing accurate content.
2. Update changed decisions/actions.
3. Add new info with [seg:id] citations.
4. Mark reversed decisions with ~~strikethrough~~.
5. Keep it concise.

Current master:
{old_master or '(empty — first meeting)'}

New entities: {entities_json}

Context: {ctx}

Return updated master.md as markdown."""
