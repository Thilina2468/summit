import { eq } from "drizzle-orm";
import { db } from "../client";
import { highlights } from "../schema/highlights";

export async function listHighlightsByMeeting(meetingId: string) {
  return db
    .select()
    .from(highlights)
    .where(eq(highlights.meetingId, meetingId))
    .orderBy(highlights.startMs);
}

export async function insertHighlight(data: {
  id: string;
  meetingId: string;
  startMs: number;
  endMs: number;
  label: string;
  rationale?: string;
}) {
  await db.insert(highlights).values(data);
}
