"""Hybrid search endpoint."""

import json
import math
import time

from fastapi import APIRouter, Depends
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.ai import get_ai_provider
from app.db.engine import get_session
from app.db.models import Meeting, TranscriptSegment

router = APIRouter(tags=["search"])


def _cosine(a: list[float], b: list[float]) -> float:
    if len(a) != len(b) or not a:
        return 0.0
    dot = sum(x * y for x, y in zip(a, b, strict=False))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(x * x for x in b))
    return dot / (na * nb) if na * nb > 0 else 0.0


@router.get("/search")
async def search(
    project_id: str,
    q: str,
    top_k: int = 8,
    session: AsyncSession = Depends(get_session),
) -> dict:
    start = time.time()
    print(f'\n[SEARCH] SEARCH — project: {project_id[:16]}… | q: "{q}"')

    # Get all segments for this project
    meeting_ids_stmt = select(Meeting.id).where(Meeting.project_id == project_id)
    meeting_ids = list((await session.exec(meeting_ids_stmt)).all())

    if not meeting_ids:
        return {"results": []}

    stmt = select(TranscriptSegment).where(TranscriptSegment.meeting_id.in_(meeting_ids))  # type: ignore[union-attr]
    all_segs = (await session.exec(stmt)).all()

    # FTS-style: simple keyword matching
    ql = q.lower()
    fts_results = [s for s in all_segs if ql in s.text.lower()]

    # Vector search if embeddings exist
    vec_results: list[tuple[TranscriptSegment, float]] = []
    embedded = [s for s in all_segs if s.embedding]
    if embedded:
        try:
            provider = get_ai_provider()
            [query_vec] = await provider.embed([q])
            for seg in embedded:
                seg_vec = json.loads(seg.embedding)  # type: ignore[arg-type]
                score = _cosine(query_vec, seg_vec)
                vec_results.append((seg, score))
            vec_results.sort(key=lambda x: x[1], reverse=True)
            vec_results = vec_results[:50]
        except Exception:
            pass

    # RRF fusion
    scores: dict[str, float] = {}
    k = 60
    for i, seg in enumerate(fts_results[:50]):
        scores[seg.id] = scores.get(seg.id, 0) + 1 / (k + i + 1)
    for i, (seg, _) in enumerate(vec_results):
        scores[seg.id] = scores.get(seg.id, 0) + 1 / (k + i + 1)

    seg_map = {s.id: s for s in all_segs}
    ranked = sorted(scores.items(), key=lambda x: x[1], reverse=True)[:top_k]

    results = []
    for sid, score in ranked:
        s = seg_map.get(sid)
        if s:
            results.append(
                {
                    "id": s.id,
                    "meeting_id": s.meeting_id,
                    "start_ms": s.start_ms,
                    "end_ms": s.end_ms,
                    "speaker": s.speaker,
                    "text": s.text,
                    "score": score,
                }
            )

    ms = int((time.time() - start) * 1000)
    print(f"   [OK] {len(results)} results in {ms}ms")
    return {"results": results}
