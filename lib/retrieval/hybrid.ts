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
 * score = sum(1 / (k + rank)) for each list the item appears in.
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
  const provider = getAIProvider();

  // 1. Embed the query
  const [queryVec] = await provider.embed([query]);
  if (!queryVec) return [];

  // 2. Vector search: load all embeddings for project, compute cosine
  const allSegments = await getAllEmbeddingsForProject(projectId);
  const vectorResults = allSegments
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

  // 3. FTS search
  const ftsResults = (await searchSegmentsFTS(projectId, query, 50)) as Array<{
    id: string;
    meeting_id: string;
    start_ms: number;
    end_ms: number;
    speaker: string;
    text: string;
  }>;

  // 4. RRF fusion
  const vecRanked = vectorResults.map((r, i) => ({ id: r.id, rank: i + 1 }));
  const ftsRanked = ftsResults.map((r, i) => ({ id: r.id, rank: i + 1 }));
  const fusedScores = rrfFuse(vecRanked, ftsRanked);

  // 5. Build unified results, dedupe, sort by fused score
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
