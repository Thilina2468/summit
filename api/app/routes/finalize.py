"""Meeting finalization — runs the full AI pipeline."""

import json
import time

from fastapi import APIRouter, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel
from pymongo import UpdateOne

from app.ai import get_ai_provider
from app.ai.provider import MeetingEntities
from app.db.models import (
    ActionItem,
    Blocker,
    Decision,
    FileDoc,
    Highlight,
    MeetingTopic,
    Speaker,
    Topic,
    TranscriptSegment,
)
from app.db.mongo import get_db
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


@router.post("/finalize")
async def finalize(body: FinalizeBody, db: AsyncIOMotorDatabase = Depends(get_db)) -> dict:
    mid = body.meeting_id
    provider = get_ai_provider()
    t0 = time.time()

    print("\n╔══════════════════════════════════════════════════════════╗")
    print(f"║  PIPELINE START — {mid}")
    print(f"║  Provider: {provider.name}")
    print("╚══════════════════════════════════════════════════════════╝")

    meeting = await db.meetings.find_one({"_id": mid})
    if not meeting:
        return {"error": "not found"}

    await db.meetings.update_one({"_id": mid}, {"$set": {"status": "processing"}})

    try:
        # Step 1: Transcribe
        _log(mid, "transcribe", "Starting…")
        t1 = time.time()
        result = await provider.transcribe(b"", "audio/webm")
        ms1 = int((time.time() - t1) * 1000)
        _log(mid, "transcribe", f"[OK] {ms1}ms — {len(result.segments)} segments")

        # Step 2: Insert segments
        segment_docs = []
        for s in result.segments:
            s.id = s.id or segment_id()
            segment_docs.append(
                TranscriptSegment(
                    _id=s.id,
                    meeting_id=mid,
                    start_ms=s.start_ms,
                    end_ms=s.end_ms,
                    speaker=s.speaker,
                    text=s.text,
                    confidence=s.confidence,
                ).model_dump(by_alias=True)
            )
        if segment_docs:
            await db.transcript_segments.insert_many(segment_docs)

        # Step 3: Speakers
        spk_stats: dict[str, dict] = {}
        for s in result.segments:
            st = spk_stats.setdefault(s.speaker, {"ms": 0, "turns": 0})
            st["ms"] += s.end_ms - s.start_ms
            st["turns"] += 1
        speaker_docs = [
            Speaker(
                _id=speaker_id(),
                project_id=meeting["project_id"],
                label=label,
                total_talk_ms=st["ms"],
                turn_count=st["turns"],
            ).model_dump(by_alias=True)
            for label, st in spk_stats.items()
        ]
        if speaker_docs:
            await db.speakers.insert_many(speaker_docs)
        _log(mid, "speakers", f"[OK] {len(spk_stats)} speakers")

        # Step 4: Embed
        _log(mid, "embed", f"Embedding {len(result.segments)} segments…")
        t4 = time.time()
        vecs = await provider.embed([s.text for s in result.segments])
        embed_ops = []
        for i, s in enumerate(result.segments):
            if i < len(vecs):
                embed_ops.append(
                    UpdateOne({"_id": s.id}, {"$set": {"embedding": json.dumps(vecs[i])}})
                )
        if embed_ops:
            await db.transcript_segments.bulk_write(embed_ops)
        _log(mid, "embed", f"[OK] {int((time.time() - t4) * 1000)}ms — {len(vecs)} embedded")

        # Step 5: Topics
        _log(mid, "topics", "Classifying…")
        topics = await provider.classify_topics(result.segments)
        topic_docs = []
        meeting_topic_docs = []
        for t in topics:
            tid = topic_id()
            topic_docs.append(
                Topic(_id=tid, project_id=meeting["project_id"], name=t).model_dump(by_alias=True)
            )
            meeting_topic_docs.append(
                MeetingTopic(meeting_id=mid, topic_id=tid).model_dump(by_alias=True)
            )
        if topic_docs:
            await db.topics.insert_many(topic_docs)
        if meeting_topic_docs:
            await db.meeting_topics.insert_many(meeting_topic_docs)
        _log(mid, "topics", f"[OK] [{', '.join(topics)}]")

        speakers_list = list(spk_stats.keys())

        # Step 6: Decisions
        _log(mid, "decisions", "Extracting…")
        decisions = await provider.extract_decisions(result.segments)
        decision_docs = [
            Decision(
                _id=decision_id(),
                meeting_id=mid,
                statement=d.statement,
                rationale=d.rationale,
                dissenters=json.dumps(d.dissenters),
                citations=json.dumps([c.__dict__ for c in d.citations]),
                confidence=d.confidence,
            ).model_dump(by_alias=True)
            for d in decisions
        ]
        if decision_docs:
            await db.decisions.insert_many(decision_docs)
        _log(mid, "decisions", f"[OK] {len(decisions)} decisions")

        # Step 7: Action items
        _log(mid, "actions", "Extracting…")
        actions = await provider.extract_action_items(result.segments, speakers_list)
        action_docs = [
            ActionItem(
                _id=action_item_id(),
                meeting_id=mid,
                project_id=meeting["project_id"],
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
            ).model_dump(by_alias=True)
            for a in actions
        ]
        if action_docs:
            await db.action_items.insert_many(action_docs)
        _log(mid, "actions", f"[OK] {len(actions)} items")

        # Step 8: Highlights
        _log(mid, "highlights", "Extracting…")
        highlights = await provider.extract_highlights(result.segments)
        highlight_docs = [
            Highlight(
                _id=highlight_id(),
                meeting_id=mid,
                start_ms=h.start_ms,
                end_ms=h.end_ms,
                label=h.label,
                rationale=h.rationale,
            ).model_dump(by_alias=True)
            for h in highlights
        ]
        if highlight_docs:
            await db.highlights.insert_many(highlight_docs)
        _log(mid, "highlights", f"[OK] {len(highlights)} highlights")

        # Step 9: Blockers
        _log(mid, "blockers", "Detecting…")
        blockers = await provider.detect_blockers(result.segments, [])
        blocker_docs = []
        for b in blockers:
            if b.is_new:
                blocker_docs.append(
                    Blocker(
                        _id=blocker_id(),
                        project_id=meeting["project_id"],
                        meeting_id=mid,
                        description=b.description,
                        owner=b.owner,
                    ).model_dump(by_alias=True)
                )
        new_blockers = len(blocker_docs)
        if blocker_docs:
            await db.blockers.insert_many(blocker_docs)
        _log(mid, "blockers", f"[OK] {len(blockers)} detected, {new_blockers} new")

        # Step 10-11: Summarize
        _log(mid, "summarize", "Generating…")
        detailed = await provider.summarize(result.segments, "detailed")
        short = await provider.summarize(result.segments, "short")
        await db.files.insert_one(
            FileDoc(
                _id=file_id(),
                project_id=meeting["project_id"],
                meeting_id=mid,
                kind="summary",
                title=f"{meeting.get('title') or 'Meeting'} — Summary",
                content=detailed,
            ).model_dump(by_alias=True)
        )
        _log(mid, "summarize", f"[OK] detailed: {len(detailed)} chars, short: {len(short)} chars")

        # Step 12: Update master
        _log(mid, "master", "Updating…")
        entities = MeetingEntities(
            decisions=list(decisions),
            action_items=list(actions),
            highlights=list(highlights),
            summary=short,
        )
        existing_master = await db.files.find_one(
            {"project_id": meeting["project_id"], "kind": "master"},
            sort=[("version", -1)],
        )
        new_master = await provider.update_master(
            existing_master["content"] if existing_master else "",
            entities,
            [],
        )
        await db.files.insert_one(
            FileDoc(
                _id=file_id(),
                project_id=meeting["project_id"],
                kind="master",
                title="Master Document",
                content=new_master,
                version=(existing_master["version"] + 1) if existing_master else 1,
            ).model_dump(by_alias=True)
        )
        _log(mid, "master", f"[OK] {len(new_master)} chars")

        # Step 13: Ready
        await db.meetings.update_one(
            {"_id": mid},
            {
                "$set": {
                    "status": "ready",
                    "duration_sec": result.duration_ms // 1000 if result.duration_ms else None,
                }
            },
        )

        total = time.time() - t0
        print("\n╔══════════════════════════════════════════════════════════╗")
        print(f"║  [OK] PIPELINE COMPLETE — {mid}")
        print(f"║  Total: {total:.1f}s | Segments: {len(result.segments)} | Decisions: {len(decisions)}")
        print(f"║  Actions: {len(actions)} | Highlights: {len(highlights)}")
        print("╚══════════════════════════════════════════════════════════╝\n")

        return {"success": True, "meeting_id": mid, "duration_ms": int(total * 1000)}

    except Exception as e:
        await db.meetings.update_one({"_id": mid}, {"$set": {"status": "failed"}})
        print(f"\n[FAIL] PIPELINE FAILED — {mid}: {e}\n")
        return {"error": str(e)}
