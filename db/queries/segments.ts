import { eq, sql } from 'drizzle-orm';
import { db } from '../client';
import { transcriptSegments } from '../schema/segments';
import { meetings } from '../schema/meetings';

export async function bulkInsertSegments(
  segments: Array<{
    id: string;
    meetingId: string;
    startMs: number;
    endMs: number;
    speaker: string;
    text: string;
    confidence?: number;
    embedding?: string;
  }>,
) {
  if (segments.length === 0) return;
  await db.insert(transcriptSegments).values(segments);
}

export async function getSegmentsByMeeting(meetingId: string) {
  return db
    .select()
    .from(transcriptSegments)
    .where(eq(transcriptSegments.meetingId, meetingId))
    .orderBy(transcriptSegments.startMs);
}

export async function updateSegmentEmbedding(id: string, embedding: string) {
  await db
    .update(transcriptSegments)
    .set({ embedding })
    .where(eq(transcriptSegments.id, id));
}

export async function searchSegmentsFTS(projectId: string, query: string, limit = 50) {
  return db.all(sql`
    SELECT s.* FROM transcript_segments s
    JOIN meetings m ON s.meeting_id = m.id
    WHERE m.project_id = ${projectId}
      AND s.rowid IN (
        SELECT rowid FROM segments_fts WHERE segments_fts MATCH ${query}
      )
    LIMIT ${limit}
  `);
}

export async function getAllEmbeddingsForProject(projectId: string) {
  return db.all(sql`
    SELECT s.id, s.meeting_id, s.start_ms, s.end_ms, s.speaker, s.text, s.embedding
    FROM transcript_segments s
    JOIN meetings m ON s.meeting_id = m.id
    WHERE m.project_id = ${projectId}
      AND s.embedding IS NOT NULL
  `) as Array<{
    id: string;
    meeting_id: string;
    start_ms: number;
    end_ms: number;
    speaker: string;
    text: string;
    embedding: string;
  }>;
}
