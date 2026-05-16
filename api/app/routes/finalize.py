"""Meeting finalization — runs the full AI pipeline."""

import json
import time
from pathlib import Path

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.ai import get_ai_provider
from app.ai.provider import MeetingEntities
from app.config import get_settings
from app.db.engine import get_session
from app.db.models import (
    ActionItem,
    Blocker,
    Decision,
    FileDoc,
    Highlight,
    Meeting,
    MeetingTopic,
    Speaker,
    Topic,
    TranscriptSegment,
)
from app.ids import (
    action_item_id,
    blocker_id,
    decision_id,
    file_id,
    highlight_id,
    segment_id,
    speaker_id,
    topic_id,
)

router = APIRouter(tags=["pipeline"])


class FinalizeBody(BaseModel):
    meeting_id: str


def _log(mid: str, step: str, msg: str) -> None:
    ts = time.strftime("%H:%M:%S")
    print(f"[{ts}] [STEP] pipeline/{step} ({mid[:12]}…) {msg}")


_MIME_BY_EXT = {
    ".webm": "audio/webm",
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".m4a": "audio/mp4",
    ".flac": "audio/flac",
}


def _load_audio(meeting: Meeting, mid: str) -> tuple[bytes, str]:
    """Resolve audio bytes for the meeting; empty bytes trigger the fixture fallback inside the provider.

    Resolution: `{settings.storage_path}/{meeting.audio_key}`. Anything missing,
    too small to be real audio, or unreadable falls back to the fixture so the
    pipeline still has something to run on in dev.
    """
    if not meeting.audio_key:
        _log(mid, "transcribe", "no audio_key → using fixture")
        return b"", "audio/webm"

    path = Path(get_settings().storage_path) / meeting.audio_key
    if not path.exists():
        _log(mid, "transcribe", f"audio_key '{meeting.audio_key}' not found at {path} → using fixture")
        return b"", "audio/webm"

    size = path.stat().st_size
    if size < 1024:
        _log(mid, "transcribe", f"audio at {path} is {size}B (likely a stub) → using fixture")
        return b"", "audio/webm"

    mime = _MIME_BY_EXT.get(path.suffix.lower(), "audio/webm")
    _log(mid, "transcribe", f"loading {size}B of {mime} from {path}")
    return path.read_bytes(), mime


@router.post("/finalize")
async def finalize(body: FinalizeBody, session: AsyncSession = Depends(get_session)) -> dict:
    mid = body.meeting_id
    provider = get_ai_provider()
    t0 = time.time()

    print("\n╔══════════════════════════════════════════════════════════╗")
    print(f"║  PIPELINE START — {mid}")
    print(f"║  Provider: {provider.name}")
    print("╚══════════════════════════════════════════════════════════╝")

    meeting = await session.get(Meeting, mid)
    if not meeting:
        return {"error": "not found"}

    meeting.status = "processing"
    await session.commit()

    try:
        # Step 1: Transcribe
        _log(mid, "transcribe", "Starting…")
        t1 = time.time()
        audio_bytes, audio_mime = _load_audio(meeting, mid)
        result = await provider.transcribe(audio_bytes, audio_mime)
        ms1 = int((time.time() - t1) * 1000)
        _log(mid, "transcribe", f"[OK] {ms1}ms — {len(result.segments)} segments")

        # Step 2: Insert segments
        for s in result.segments:
            s.id = s.id or segment_id()
            session.add(
                TranscriptSegment(
                    id=s.id,
                    meeting_id=mid,
                    start_ms=s.start_ms,
                    end_ms=s.end_ms,
                    speaker=s.speaker,
                    text=s.text,
                    confidence=s.confidence,
                )
            )
        await session.commit()

        # Step 3: Speakers
        spk_stats: dict[str, dict] = {}
        for s in result.segments:
            st = spk_stats.setdefault(s.speaker, {"ms": 0, "turns": 0})
            st["ms"] += s.end_ms - s.start_ms
            st["turns"] += 1
        for label, st in spk_stats.items():
            session.add(
                Speaker(
                    id=speaker_id(),
                    project_id=meeting.project_id,
                    label=label,
                    total_talk_ms=st["ms"],
                    turn_count=st["turns"],
                )
            )
        await session.commit()
        _log(mid, "speakers", f"[OK] {len(spk_stats)} speakers")

        # Step 4: Embed
        _log(mid, "embed", f"Embedding {len(result.segments)} segments…")
        t4 = time.time()
        vecs = await provider.embed([s.text for s in result.segments])
        for i, s in enumerate(result.segments):
            if i < len(vecs):
                stmt = select(TranscriptSegment).where(TranscriptSegment.id == s.id)
                seg = (await session.exec(stmt)).first()
                if seg:
                    seg.embedding = json.dumps(vecs[i])
        await session.commit()
        _log(mid, "embed", f"[OK] {int((time.time() - t4) * 1000)}ms — {len(vecs)} embedded")

        # Step 5: Topics
        _log(mid, "topics", "Classifying…")
        topics = await provider.classify_topics(result.segments)
        for t in topics:
            tid = topic_id()
            session.add(Topic(id=tid, project_id=meeting.project_id, name=t))
            session.add(MeetingTopic(meeting_id=mid, topic_id=tid))
        await session.commit()
        _log(mid, "topics", f"[OK] [{', '.join(topics)}]")

        speakers_list = list(spk_stats.keys())

        # Step 6: Decisions
        _log(mid, "decisions", "Extracting…")
        decisions = await provider.extract_decisions(result.segments)
        for d in decisions:
            session.add(
                Decision(
                    id=decision_id(),
                    meeting_id=mid,
                    statement=d.statement,
                    rationale=d.rationale,
                    dissenters=json.dumps(d.dissenters),
                    citations=json.dumps([c.__dict__ for c in d.citations]),
                    confidence=d.confidence,
                )
            )
        await session.commit()
        _log(mid, "decisions", f"[OK] {len(decisions)} decisions")

        # Step 7: Action items
        _log(mid, "actions", "Extracting…")
        actions = await provider.extract_action_items(result.segments, speakers_list)
        for a in actions:
            session.add(
                ActionItem(
                    id=action_item_id(),
                    meeting_id=mid,
                    project_id=meeting.project_id,
                    title=a.title,
                    owner_speaker=a.owner_speaker,
                    due_date=a.due_date,
                    priority=a.priority,
                    evidence=json.dumps(
                        {
                            "quote": a.evidence_quote,
                            "segmentId": a.evidence_segment_id,
                            "startMs": a.evidence_start_ms,
                        }
                    ),
                    confidence=a.confidence,
                )
            )
        await session.commit()
        _log(mid, "actions", f"[OK] {len(actions)} items")

        # Step 8: Highlights
        _log(mid, "highlights", "Extracting…")
        highlights = await provider.extract_highlights(result.segments)
        for h in highlights:
            session.add(
                Highlight(
                    id=highlight_id(),
                    meeting_id=mid,
                    start_ms=h.start_ms,
                    end_ms=h.end_ms,
                    label=h.label,
                    rationale=h.rationale,
                )
            )
        await session.commit()
        _log(mid, "highlights", f"[OK] {len(highlights)} highlights")

        # Step 9: Blockers
        _log(mid, "blockers", "Detecting…")
        blockers = await provider.detect_blockers(result.segments, [])
        new_blockers = 0
        for b in blockers:
            if b.is_new:
                session.add(
                    Blocker(
                        id=blocker_id(),
                        project_id=meeting.project_id,
                        meeting_id=mid,
                        description=b.description,
                        owner=b.owner,
                    )
                )
                new_blockers += 1
        await session.commit()
        _log(mid, "blockers", f"[OK] {len(blockers)} detected, {new_blockers} new")

        # Step 10-11: Summarize
        _log(mid, "summarize", "Generating…")
        detailed = await provider.summarize(result.segments, "detailed")
        short = await provider.summarize(result.segments, "short")
        session.add(
            FileDoc(
                id=file_id(),
                project_id=meeting.project_id,
                meeting_id=mid,
                kind="summary",
                title=f"{meeting.title or 'Meeting'} — Summary",
                content=detailed,
            )
        )
        await session.commit()
        _log(mid, "summarize", f"[OK] detailed: {len(detailed)} chars, short: {len(short)} chars")

        # Step 12: Update master
        _log(mid, "master", "Updating…")
        entities = MeetingEntities(
            decisions=list(decisions),
            action_items=list(actions),
            highlights=list(highlights),
            summary=short,
        )
        existing_master = (
            await session.exec(
                select(FileDoc)
                .where(FileDoc.project_id == meeting.project_id, FileDoc.kind == "master")
                .order_by(FileDoc.version.desc())
                .limit(1)  # type: ignore[union-attr]
            )
        ).first()
        new_master = await provider.update_master(
            existing_master.content if existing_master else "",
            entities,
            [],
        )
        session.add(
            FileDoc(
                id=file_id(),
                project_id=meeting.project_id,
                kind="master",
                title="Master Document",
                content=new_master,
                version=(existing_master.version + 1) if existing_master else 1,
            )
        )
        await session.commit()
        _log(mid, "master", f"[OK] {len(new_master)} chars")

        # Step 13: Ready
        meeting.status = "ready"
        meeting.duration_sec = result.duration_ms // 1000 if result.duration_ms else None
        await session.commit()

        total = time.time() - t0
        print("\n╔══════════════════════════════════════════════════════════╗")
        print(f"║  [OK] PIPELINE COMPLETE — {mid}")
        print(f"║  Total: {total:.1f}s | Segments: {len(result.segments)} | Decisions: {len(decisions)}")
        print(f"║  Actions: {len(actions)} | Highlights: {len(highlights)}")
        print("╚══════════════════════════════════════════════════════════╝\n")

        return {"success": True, "meeting_id": mid, "duration_ms": int(total * 1000)}

    except Exception as e:
        meeting.status = "failed"
        await session.commit()
        print(f"\n[FAIL] PIPELINE FAILED — {mid}: {e}\n")
        return {"error": str(e)}
