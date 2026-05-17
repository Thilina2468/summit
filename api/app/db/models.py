"""All 14 SQLModel tables — mirrors the Drizzle schema 1:1."""

from datetime import datetime

from sqlmodel import Field, SQLModel


def _now() -> str:
    return datetime.now().isoformat()


# ── Projects ──
class Project(SQLModel, table=True):
    __tablename__ = "projects"
    id: str = Field(primary_key=True)
    name: str
    category: str = "other"  # saas | media | web-service | other
    description: str | None = None
    brief_text: str | None = None
    brief_generated_at: str | None = None
    created_at: str = Field(default_factory=_now)


# ── Meetings ──
class Meeting(SQLModel, table=True):
    __tablename__ = "meetings"
    id: str = Field(primary_key=True)
    project_id: str = Field(foreign_key="projects.id")
    title: str | None = None
    description: str | None = None
    type: str = "in_person"  # in_person | online
    duration_sec: int | None = None
    status: str = "recording"  # recording | processing | ready | failed
    audio_key: str | None = None
    recorded_at: str | None = None
    created_at: str = Field(default_factory=_now)


# ── Transcript Segments ──
class TranscriptSegment(SQLModel, table=True):
    __tablename__ = "transcript_segments"
    id: str = Field(primary_key=True)
    meeting_id: str = Field(foreign_key="meetings.id")
    start_ms: int
    end_ms: int
    speaker: str
    text: str
    confidence: float | None = None
    embedding: str | None = None  # JSON float array


# ── Speakers ──
class Speaker(SQLModel, table=True):
    __tablename__ = "speakers"
    id: str = Field(primary_key=True)
    project_id: str = Field(foreign_key="projects.id")
    label: str
    resolved_name: str | None = None
    total_talk_ms: int = 0
    turn_count: int = 0
    created_at: str = Field(default_factory=_now)


# ── Files ──
class FileDoc(SQLModel, table=True):
    __tablename__ = "files"
    id: str = Field(primary_key=True)
    project_id: str = Field(foreign_key="projects.id")
    meeting_id: str | None = Field(default=None, foreign_key="meetings.id")
    kind: str  # master | summary | decisions | actions | risks | custom
    title: str
    content: str
    version: int = 1
    prompt_version: str | None = None
    created_at: str = Field(default_factory=_now)


# ── Decisions ──
class Decision(SQLModel, table=True):
    __tablename__ = "decisions"
    id: str = Field(primary_key=True)
    meeting_id: str = Field(foreign_key="meetings.id")
    topic_id: str | None = None
    statement: str
    rationale: str | None = None
    dissenters: str | None = None  # JSON
    citations: str | None = None  # JSON
    status: str = "active"  # active | revised | reversed
    confidence: float | None = None
    created_at: str = Field(default_factory=_now)


# ── Action Items ──
class ActionItem(SQLModel, table=True):
    __tablename__ = "action_items"
    id: str = Field(primary_key=True)
    meeting_id: str = Field(foreign_key="meetings.id")
    project_id: str = Field(foreign_key="projects.id")
    title: str
    owner_speaker: str | None = None
    due_date: str | None = None
    priority: str = "medium"  # low | medium | high | urgent
    status: str = "open"  # open | in_progress | done | cancelled
    evidence: str | None = None  # JSON
    confidence: float | None = None
    created_at: str = Field(default_factory=_now)


# ── Highlights ──
class Highlight(SQLModel, table=True):
    __tablename__ = "highlights"
    id: str = Field(primary_key=True)
    meeting_id: str = Field(foreign_key="meetings.id")
    start_ms: int
    end_ms: int
    label: str
    rationale: str | None = None
    created_at: str = Field(default_factory=_now)


# ── Topics ──
class Topic(SQLModel, table=True):
    __tablename__ = "topics"
    id: str = Field(primary_key=True)
    project_id: str = Field(foreign_key="projects.id")
    name: str
    parent_id: str | None = None
    created_at: str = Field(default_factory=_now)


class MeetingTopic(SQLModel, table=True):
    __tablename__ = "meeting_topics"
    meeting_id: str = Field(foreign_key="meetings.id", primary_key=True)
    topic_id: str = Field(foreign_key="topics.id", primary_key=True)


# ── Blockers ──
class Blocker(SQLModel, table=True):
    __tablename__ = "blockers"
    id: str = Field(primary_key=True)
    project_id: str = Field(foreign_key="projects.id")
    meeting_id: str = Field(foreign_key="meetings.id")
    description: str
    owner: str | None = None
    status: str = "open"  # open | resolved
    resolution_meeting_id: str | None = None
    created_at: str = Field(default_factory=_now)


# ── Changes ──
class Change(SQLModel, table=True):
    __tablename__ = "changes"
    id: str = Field(primary_key=True)
    project_id: str = Field(foreign_key="projects.id")
    meeting_id: str = Field(foreign_key="meetings.id")
    kind: str  # new_decision | modified_decision | reversed_decision | resolved_blocker | repeated_issue
    entity_type: str
    entity_id: str
    description: str
    before_snapshot: str | None = None
    after_snapshot: str | None = None
    created_at: str = Field(default_factory=_now)


# ── Conversations ──
class Conversation(SQLModel, table=True):
    __tablename__ = "conversations"
    id: str = Field(primary_key=True)
    project_id: str = Field(foreign_key="projects.id")
    title: str = "General"
    created_at: str = Field(default_factory=_now)


class Message(SQLModel, table=True):
    __tablename__ = "messages"
    id: str = Field(primary_key=True)
    conversation_id: str = Field(foreign_key="conversations.id")
    role: str  # user | assistant
    content: str
    citations: str | None = None  # JSON
    created_at: str = Field(default_factory=_now)


# ── AI Calls ──
class AICall(SQLModel, table=True):
    __tablename__ = "ai_calls"
    id: str = Field(primary_key=True)
    feature: str
    model: str
    input_tokens: int = 0
    output_tokens: int = 0
    cached_tokens: int = 0
    cost_usd: float = 0.0
    latency_ms: int = 0
    meeting_id: str | None = None
    created_at: str = Field(default_factory=_now)


class Source(SQLModel, table=True):
    __tablename__ = "sources"
    id: str = Field(primary_key=True)
    project_id: str = Field(foreign_key="projects.id")
    meeting_id: str | None = Field(default=None, foreign_key="meetings.id")
    name: str
    file_type: str
    size_bytes: int = 0
    content: str | None = None
    file_path: str | None = None
    created_at: str = Field(default_factory=_now)
