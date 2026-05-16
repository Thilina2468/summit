"""All 14 SQLModel tables — mirrors the Drizzle schema 1:1."""

from datetime import datetime
from typing import Optional

from sqlmodel import Field, SQLModel


def _now() -> str:
    return datetime.utcnow().isoformat()


# ── Projects ──
class Project(SQLModel, table=True):
    __tablename__ = "projects"
    id: str = Field(primary_key=True)
    name: str
    category: str = "other"  # saas | media | web-service | other
    description: Optional[str] = None
    created_at: str = Field(default_factory=_now)


# ── Meetings ──
class Meeting(SQLModel, table=True):
    __tablename__ = "meetings"
    id: str = Field(primary_key=True)
    project_id: str = Field(foreign_key="projects.id")
    title: Optional[str] = None
    type: str = "in_person"  # in_person | online
    duration_sec: Optional[int] = None
    status: str = "recording"  # recording | processing | ready | failed
    audio_key: Optional[str] = None
    recorded_at: Optional[str] = None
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
    confidence: Optional[float] = None
    embedding: Optional[str] = None  # JSON float array


# ── Speakers ──
class Speaker(SQLModel, table=True):
    __tablename__ = "speakers"
    id: str = Field(primary_key=True)
    project_id: str = Field(foreign_key="projects.id")
    label: str
    resolved_name: Optional[str] = None
    total_talk_ms: int = 0
    turn_count: int = 0
    created_at: str = Field(default_factory=_now)


# ── Files ──
class FileDoc(SQLModel, table=True):
    __tablename__ = "files"
    id: str = Field(primary_key=True)
    project_id: str = Field(foreign_key="projects.id")
    meeting_id: Optional[str] = Field(default=None, foreign_key="meetings.id")
    kind: str  # master | summary | decisions | actions | risks | custom
    title: str
    content: str
    version: int = 1
    prompt_version: Optional[str] = None
    created_at: str = Field(default_factory=_now)


# ── Decisions ──
class Decision(SQLModel, table=True):
    __tablename__ = "decisions"
    id: str = Field(primary_key=True)
    meeting_id: str = Field(foreign_key="meetings.id")
    topic_id: Optional[str] = None
    statement: str
    rationale: Optional[str] = None
    dissenters: Optional[str] = None  # JSON
    citations: Optional[str] = None  # JSON
    status: str = "active"  # active | revised | reversed
    confidence: Optional[float] = None
    created_at: str = Field(default_factory=_now)


# ── Action Items ──
class ActionItem(SQLModel, table=True):
    __tablename__ = "action_items"
    id: str = Field(primary_key=True)
    meeting_id: str = Field(foreign_key="meetings.id")
    project_id: str = Field(foreign_key="projects.id")
    title: str
    owner_speaker: Optional[str] = None
    due_date: Optional[str] = None
    priority: str = "medium"  # low | medium | high | urgent
    status: str = "open"  # open | in_progress | done | cancelled
    evidence: Optional[str] = None  # JSON
    confidence: Optional[float] = None
    created_at: str = Field(default_factory=_now)


# ── Highlights ──
class Highlight(SQLModel, table=True):
    __tablename__ = "highlights"
    id: str = Field(primary_key=True)
    meeting_id: str = Field(foreign_key="meetings.id")
    start_ms: int
    end_ms: int
    label: str
    rationale: Optional[str] = None
    created_at: str = Field(default_factory=_now)


# ── Topics ──
class Topic(SQLModel, table=True):
    __tablename__ = "topics"
    id: str = Field(primary_key=True)
    project_id: str = Field(foreign_key="projects.id")
    name: str
    parent_id: Optional[str] = None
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
    owner: Optional[str] = None
    status: str = "open"  # open | resolved
    resolution_meeting_id: Optional[str] = None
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
    before_snapshot: Optional[str] = None
    after_snapshot: Optional[str] = None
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
    citations: Optional[str] = None  # JSON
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
    meeting_id: Optional[str] = None
    created_at: str = Field(default_factory=_now)
