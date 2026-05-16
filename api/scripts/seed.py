"""
Seed script — populates the DB with 2 projects, meetings, and runs
the AI pipeline to generate real decisions/actions/highlights from Groq.

Run: python -m scripts.seed (from api/ folder)
"""

import asyncio
import os
import sys

# Add parent to path so we can import app
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import json
import time

from app.ai import get_ai_provider
from app.ai.provider import TranscriptSegment as TSeg
from app.db.engine import async_session, init_db
from app.db.models import Conversation, Meeting, Message, Project, Speaker, TranscriptSegment
from app.ids import conversation_id, meeting_id, message_id, project_id, segment_id, speaker_id

# ── Raw transcript data (realistic meeting content) ──
KICKOFF_TRANSCRIPT = [
    {
        "spk": "Priya",
        "start": 0,
        "end": 8500,
        "txt": "Alright everyone, let's kick off. We have three items on the agenda — pricing model, Q3 timeline, and the GDPR question that came up last week.",
    },
    {
        "spk": "Dex",
        "start": 9000,
        "end": 18000,
        "txt": "On pricing, I've been looking at the numbers. The per-meeting model is confusing buyers in every demo. I think we should switch to flat per-seat.",
    },
    {
        "spk": "Priya",
        "start": 18500,
        "end": 26000,
        "txt": "I agree. Let's go with ninety-nine dollars per seat per month. Simple to quote, simple to forecast. Sara, any pushback from finance?",
    },
    {
        "spk": "Sara",
        "start": 26500,
        "end": 34000,
        "txt": "No objections on the price point, but we need to decide on the trial period. Fourteen or thirty days?",
    },
    {
        "spk": "Dex",
        "start": 34500,
        "end": 42000,
        "txt": "Fourteen days works. I'll update the billing integration by Friday and remove the per-meeting metering code path.",
    },
    {
        "spk": "Priya",
        "start": 42500,
        "end": 52000,
        "txt": "Great. Moving to Q3 timeline. We originally said August first for beta, but the onboarding redesign is bigger than we scoped.",
    },
    {
        "spk": "Adel",
        "start": 52500,
        "end": 63000,
        "txt": "Backend is on schedule. Onboarding redesign is the bottleneck — realistically August fifteenth.",
    },
    {
        "spk": "Sara",
        "start": 63500,
        "end": 72000,
        "txt": "One concern — we're blocked on SSO integration with the vendor. Two enterprise deals depend on it.",
    },
    {
        "spk": "Priya",
        "start": 72500,
        "end": 82000,
        "txt": "Let's escalate. Sara, can you get the vendor's VP on a call this week? GDPR is also in scope now — three customers asked.",
    },
    {
        "spk": "Dex",
        "start": 82500,
        "end": 90000,
        "txt": "I'll draft a one-pager on EU data residency so sales has something to send. Ready by tomorrow.",
    },
]

DESIGN_REVIEW_TRANSCRIPT = [
    {
        "spk": "Adel",
        "start": 0,
        "end": 10000,
        "txt": "Alright, let's review the API design. I've got the OpenAPI spec ready for the three core endpoints — projects, meetings, and transcripts.",
    },
    {
        "spk": "Dex",
        "start": 10500,
        "end": 20000,
        "txt": "Looks good. One thing — the pagination on the meetings endpoint should use cursor-based, not offset. We'll hit performance issues at scale.",
    },
    {
        "spk": "Adel",
        "start": 20500,
        "end": 30000,
        "txt": "Fair point. I'll switch to cursor pagination. Also, should we add rate limiting now or later?",
    },
    {
        "spk": "Priya",
        "start": 30500,
        "end": 40000,
        "txt": "Add it now. Better to have it from day one than bolt it on later. Use a sliding window, 100 requests per minute per key.",
    },
    {
        "spk": "Dex",
        "start": 40500,
        "end": 50000,
        "txt": "For auth, I'm proposing API keys for server-to-server and JWT for the web frontend. Both validate through the same middleware.",
    },
    {
        "spk": "Sara",
        "start": 50500,
        "end": 58000,
        "txt": "Make sure the JWT refresh flow works offline in the Tauri app. Users should stay logged in even without internet.",
    },
    {
        "spk": "Adel",
        "start": 58500,
        "end": 66000,
        "txt": "Good call. I'll add a 30-day offline grace period with a cached refresh token. Let's also add versioning — v1 prefix on all routes.",
    },
    {
        "spk": "Priya",
        "start": 66500,
        "end": 75000,
        "txt": "Agreed. Ship v1, keep it stable for 6 months minimum. Breaking changes only in v2. Let's document this in an ADR.",
    },
]


async def seed():
    await init_db()
    provider = get_ai_provider()
    print(f"\n[SEED] Seeding database with AI provider: {provider.name}")
    print("=" * 60)

    async with async_session() as session:
        # ── Project 1: Acme Corp ──
        p1_id = project_id()
        session.add(
            Project(
                id=p1_id,
                name="Acme Corp",
                category="saas",
                description="SaaS product launch — pricing, timeline, and GTM.",
            )
        )

        # ── Project 2: API Gateway ──
        p2_id = project_id()
        session.add(
            Project(
                id=p2_id,
                name="API Gateway",
                category="web-service",
                description="Backend infrastructure and API design.",
            )
        )
        await session.commit()
        print("[OK] 2 projects created")

        # ── Meeting 1: Kickoff ──
        m1_id = meeting_id()
        session.add(
            Meeting(
                id=m1_id,
                project_id=p1_id,
                title="Kickoff — Pricing & Timeline",
                type="in_person",
                status="processing",
            )
        )

        # ── Meeting 2: Design Review ──
        m2_id = meeting_id()
        session.add(
            Meeting(
                id=m2_id,
                project_id=p2_id,
                title="API Design Review",
                type="online",
                status="processing",
            )
        )
        await session.commit()
        print("[OK] 2 meetings created")

        # ── Insert segments for both meetings ──
        async def insert_transcript(mid: str, pid: str, transcript: list[dict]) -> list[TSeg]:
            segs = []
            spk_stats: dict[str, dict] = {}
            for t in transcript:
                sid = segment_id()
                session.add(
                    TranscriptSegment(
                        id=sid,
                        meeting_id=mid,
                        start_ms=t["start"],
                        end_ms=t["end"],
                        speaker=t["spk"],
                        text=t["txt"],
                        confidence=0.92,
                    )
                )
                segs.append(
                    TSeg(
                        id=sid,
                        start_ms=t["start"],
                        end_ms=t["end"],
                        speaker=t["spk"],
                        text=t["txt"],
                        confidence=0.92,
                    )
                )
                st = spk_stats.setdefault(t["spk"], {"ms": 0, "turns": 0})
                st["ms"] += t["end"] - t["start"]
                st["turns"] += 1

            for label, st in spk_stats.items():
                session.add(
                    Speaker(
                        id=speaker_id(),
                        project_id=pid,
                        label=label,
                        total_talk_ms=st["ms"],
                        turn_count=st["turns"],
                    )
                )
            await session.commit()
            return segs

        segs1 = await insert_transcript(m1_id, p1_id, KICKOFF_TRANSCRIPT)
        print(f"[OK] {len(segs1)} segments + speakers for Kickoff")

        segs2 = await insert_transcript(m2_id, p2_id, DESIGN_REVIEW_TRANSCRIPT)
        print(f"[OK] {len(segs2)} segments + speakers for Design Review")

        # ── Run AI on Meeting 1 ──
        print("\n[AI] Running AI extraction on Kickoff meeting...")
        t0 = time.time()

        print("   Embedding segments...")
        vecs = await provider.embed([s.text for s in segs1])
        for i, s in enumerate(segs1):
            if i < len(vecs):
                seg = await session.get(TranscriptSegment, s.id)
                if seg:
                    seg.embedding = json.dumps(vecs[i])
        await session.commit()
        print(f"   [OK] {len(vecs)} embeddings stored")

        print("   Extracting decisions...")
        decisions = await provider.extract_decisions(segs1)
        from app.db.models import Decision
        from app.ids import decision_id

        for d in decisions:
            session.add(
                Decision(
                    id=decision_id(),
                    meeting_id=m1_id,
                    statement=d.statement,
                    rationale=d.rationale,
                    citations=json.dumps([c.__dict__ for c in d.citations]),
                    confidence=d.confidence,
                )
            )
        await session.commit()
        print(f"   [OK] {len(decisions)} decisions")

        print("   Extracting action items...")
        actions = await provider.extract_action_items(segs1, ["Priya", "Dex", "Sara", "Adel"])
        from app.db.models import ActionItem
        from app.ids import action_item_id

        for a in actions:
            session.add(
                ActionItem(
                    id=action_item_id(),
                    meeting_id=m1_id,
                    project_id=p1_id,
                    title=a.title,
                    owner_speaker=a.owner_speaker,
                    due_date=a.due_date,
                    priority=a.priority,
                    confidence=a.confidence,
                    evidence=json.dumps({"quote": a.evidence_quote}),
                )
            )
        await session.commit()
        print(f"   [OK] {len(actions)} action items")

        print("   Extracting highlights...")
        highlights = await provider.extract_highlights(segs1)
        from app.db.models import Highlight
        from app.ids import highlight_id

        for h in highlights:
            session.add(
                Highlight(
                    id=highlight_id(),
                    meeting_id=m1_id,
                    start_ms=h.start_ms,
                    end_ms=h.end_ms,
                    label=h.label,
                    rationale=h.rationale,
                )
            )
        await session.commit()
        print(f"   [OK] {len(highlights)} highlights")

        print("   Generating summary...")
        summary = await provider.summarize(segs1, "detailed")
        from app.db.models import FileDoc
        from app.ids import file_id

        session.add(
            FileDoc(
                id=file_id(),
                project_id=p1_id,
                meeting_id=m1_id,
                kind="summary",
                title="Kickoff — Summary",
                content=summary,
            )
        )
        await session.commit()
        print(f"   [OK] Summary ({len(summary)} chars)")

        print("   Generating master doc...")
        from app.ai.provider import MeetingEntities

        entities = MeetingEntities(decisions=decisions, action_items=actions, highlights=highlights, summary=summary)
        master = await provider.update_master("", entities, [])
        session.add(
            FileDoc(
                id=file_id(),
                project_id=p1_id,
                kind="master",
                title="Master Document",
                content=master,
            )
        )
        await session.commit()
        print(f"   [OK] Master doc ({len(master)} chars)")

        # Mark meetings ready
        m1 = await session.get(Meeting, m1_id)
        if m1:
            m1.status = "ready"
            m1.duration_sec = 90
            m1.recorded_at = "2026-05-10T14:00:00Z"
        m2 = await session.get(Meeting, m2_id)
        if m2:
            m2.status = "ready"
            m2.duration_sec = 75
            m2.recorded_at = "2026-05-13T15:00:00Z"
        await session.commit()

        # ── Chat conversation ──
        conv_id = conversation_id()
        session.add(Conversation(id=conv_id, project_id=p1_id, title="General"))
        session.add(
            Message(
                id=message_id(),
                conversation_id=conv_id,
                role="user",
                content="What did we decide about pricing?",
            )
        )
        session.add(
            Message(
                id=message_id(),
                conversation_id=conv_id,
                role="assistant",
                content="The team decided on **flat $99/seat/month pricing**, replacing the per-meeting model [seg:seg_fixture_003]. Sara suggested a **14-day free trial** with no credit card required.",
            )
        )
        await session.commit()

        total = time.time() - t0
        print(f"\n{'=' * 60}")
        print(f"[SEED] Seed complete in {total:.1f}s")
        print(f"   2 projects, 2 meetings, {len(segs1) + len(segs2)} segments")
        print(f"   {len(decisions)} decisions, {len(actions)} actions, {len(highlights)} highlights")
        print("   1 summary, 1 master doc, 1 chat conversation")
        print(f"{'=' * 60}\n")


if __name__ == "__main__":
    asyncio.run(seed())
