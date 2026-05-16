"""Pydantic models for Mongo documents — one class per collection.

`id` is the nanoid string, stored as Mongo's `_id`. When inserting, dump with
`by_alias=True`; when returning to clients, use `app.db.mongo.to_response`
to rename `_id` back to `id`.
"""

from datetime import UTC, datetime

from pydantic import BaseModel, ConfigDict, Field


def _now() -> str:
    return datetime.now(UTC).replace(tzinfo=None).isoformat()


class _Doc(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="allow")

    id: str = Field(alias="_id")


class Project(_Doc):
    name: str
    category: str = "other"  # saas | media | web-service | other
    description: str | None = None
    folder_id: str | None = None
    created_at: str = Field(default_factory=_now)


class Folder(_Doc):
    name: str
    parent_id: str | None = None  # nullable for top-level folders
    created_at: str = Field(default_factory=_now)


class Meeting(_Doc):
    project_id: str
    title: str | None = None
    type: str = "in_person"  # in_person | online
    duration_sec: int | None = None
    status: str = "recording"  # recording | processing | ready | failed
    audio_key: str | None = None
    recorded_at: str | None = None
    created_at: str = Field(default_factory=_now)


class TranscriptSegment(_Doc):
    meeting_id: str
    start_ms: int
    end_ms: int
    speaker: str
    text: str
    confidence: float | None = None
    embedding: str | None = None  # JSON float array


class Speaker(_Doc):
    project_id: str
    label: str
    resolved_name: str | None = None
    total_talk_ms: int = 0
    turn_count: int = 0
    created_at: str = Field(default_factory=_now)


class FileDoc(_Doc):
    project_id: str
    meeting_id: str | None = None
    kind: str  # master | summary | decisions | actions | risks | custom
    title: str
    content: str
    version: int = 1
    prompt_version: str | None = None
    created_at: str = Field(default_factory=_now)


class Decision(_Doc):
    meeting_id: str
    topic_id: str | None = None
    statement: str
    rationale: str | None = None
    dissenters: str | None = None  # JSON
    citations: str | None = None  # JSON
    status: str = "active"  # active | revised | reversed
    confidence: float | None = None
    created_at: str = Field(default_factory=_now)


class ActionItem(_Doc):
    meeting_id: str
    project_id: str
    title: str
    owner_speaker: str | None = None
    due_date: str | None = None
    priority: str = "medium"  # low | medium | high | urgent
    status: str = "open"  # open | in_progress | done | cancelled
    evidence: str | None = None  # JSON
    confidence: float | None = None
    created_at: str = Field(default_factory=_now)


class Highlight(_Doc):
    meeting_id: str
    start_ms: int
    end_ms: int
    label: str
    rationale: str | None = None
    created_at: str = Field(default_factory=_now)


class Topic(_Doc):
    project_id: str
    name: str
    parent_id: str | None = None
    created_at: str = Field(default_factory=_now)


class MeetingTopic(BaseModel):
    """Join doc — uniqueness enforced by composite index, no surrogate id."""

    model_config = ConfigDict(extra="allow")

    meeting_id: str
    topic_id: str


class Blocker(_Doc):
    project_id: str
    meeting_id: str
    description: str
    owner: str | None = None
    status: str = "open"  # open | resolved
    resolution_meeting_id: str | None = None
    created_at: str = Field(default_factory=_now)


class Change(_Doc):
    project_id: str
    meeting_id: str
    kind: str  # new_decision | modified_decision | reversed_decision | resolved_blocker | repeated_issue
    entity_type: str
    entity_id: str
    description: str
    before_snapshot: str | None = None
    after_snapshot: str | None = None
    created_at: str = Field(default_factory=_now)


class Conversation(_Doc):
    project_id: str
    title: str = "General"
    created_at: str = Field(default_factory=_now)


class Message(_Doc):
    conversation_id: str
    role: str  # user | assistant
    content: str
    citations: str | None = None  # JSON
    created_at: str = Field(default_factory=_now)


class AICall(_Doc):
    feature: str
    model: str
    input_tokens: int = 0
    output_tokens: int = 0
    cached_tokens: int = 0
    cost_usd: float = 0.0
    latency_ms: int = 0
    meeting_id: str | None = None
    created_at: str = Field(default_factory=_now)
