import { getAllEmbeddingsForProject, searchSegmentsFTS } from '@/db/queries/segments';
import { getAIProvider } from '@/lib/ai';
import { cosineSimilarity } from './cosine';

interface RetrievedSegment {
  id: string;
  meetingId: string;
  startMs: number;
  endMs: number;
  speaker: string;
  text: string;
  score: number;
}

/**
 * Reciprocal Rank Fusion: merges two ranked lists into one.
 */
function rrfFuse(
  list1: Array<{ id: string; rank: number }>,
  list2: Array<{ id: string; rank: number }>,
  k = 60,
): Map<string, number> {
  const scores = new Map<string, number>();

  for (const item of list1) {
    scores.set(item.id, (scores.get(item.id) ?? 0) + 1 / (k + item.rank));
  }
  for (const item of list2) {
    scores.set(item.id, (scores.get(item.id) ?? 0) + 1 / (k + item.rank));
  }

  return scores;
}

export async function hybridSearch(
  projectId: string,
  query: string,
  topK = 8,
): Promise<RetrievedSegment[]> {
  // ── 1. FTS search (always works, no external dependency) ──
  let ftsResults: Array<{
    id: string;
    meeting_id: string;
    start_ms: number;
    end_ms: number;
    speaker: string;
    text: string;
  }> = [];

  try {
    ftsResults = (await searchSegmentsFTS(projectId, query, 50)) as typeof ftsResults;
  } catch {
    // FTS5 table might not exist yet — graceful fallback
    ftsResults = [];
  }

  // ── 2. Vector search (only if embeddings exist + provider is reachable) ──
  let vectorResults: Array<{
    id: string;
    meeting_id: string;
    start_ms: number;
    end_ms: number;
    speaker: string;
    text: string;
    score: number;
  }> = [];

  try {
    const allSegments = await getAllEmbeddingsForProject(projectId);

    // Only do vector search if we have embedded segments
    if (allSegments.length > 0) {
      const provider = getAIProvider();
      const [queryVec] = await provider.embed([query]);

      if (queryVec) {
        vectorResults = allSegments
          .map((seg) => {
            const embedding = JSON.parse(seg.embedding) as number[];
            return {
              id: seg.id,
              meeting_id: seg.meeting_id,
              start_ms: seg.start_ms,
              end_ms: seg.end_ms,
              speaker: seg.speaker,
              text: seg.text,
              score: cosineSimilarity(queryVec, embedding),
            };
          })
          .sort((a, b) => b.score - a.score)
          .slice(0, 50);
      }
    }
  } catch {
    // Ollama/Gemini not running — skip vector search, use FTS only
  }

  // ── 3. If both are empty, return nothing ──
  if (ftsResults.length === 0 && vectorResults.length === 0) {
    return [];
  }

  // ── 4. If only FTS results (no embeddings), return FTS ranked ──
  if (vectorResults.length === 0) {
    return ftsResults.slice(0, topK).map((seg, i) => ({
      id: seg.id,
      meetingId: seg.meeting_id,
      startMs: seg.start_ms,
      endMs: seg.end_ms,
      speaker: seg.speaker,
      text: seg.text,
      score: 1 / (60 + i + 1), // RRF-style score from single list
    }));
  }

  // ── 5. Both available: RRF fusion ──
  const vecRanked = vectorResults.map((r, i) => ({ id: r.id, rank: i + 1 }));
  const ftsRanked = ftsResults.map((r, i) => ({ id: r.id, rank: i + 1 }));
  const fusedScores = rrfFuse(vecRanked, ftsRanked);

  const segmentMap = new Map<string, RetrievedSegment>();

  for (const seg of vectorResults) {
    segmentMap.set(seg.id, {
      id: seg.id,
      meetingId: seg.meeting_id,
      startMs: seg.start_ms,
      endMs: seg.end_ms,
      speaker: seg.speaker,
      text: seg.text,
      score: fusedScores.get(seg.id) ?? 0,
    });
  }

  for (const seg of ftsResults) {
    if (!segmentMap.has(seg.id)) {
      segmentMap.set(seg.id, {
        id: seg.id,
        meetingId: seg.meeting_id,
        startMs: seg.start_ms,
        endMs: seg.end_ms,
        speaker: seg.speaker,
        text: seg.text,
        score: fusedScores.get(seg.id) ?? 0,
      });
    }
  }

  return [...segmentMap.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
