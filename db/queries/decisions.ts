import { eq, desc, inArray, sql } from "drizzle-orm";
import { db } from "../client";
import { decisions } from "../schema/decisions";
import { meetings } from "../schema/meetings";

export async function listDecisionsByMeeting(meetingId: string) {
  return db
    .select()
    .from(decisions)
    .where(eq(decisions.meetingId, meetingId))
    .orderBy(desc(decisions.createdAt));
}

export async function listDecisionsByProject(projectId: string) {
  const projectMeetings = await db
    .select({ id: meetings.id })
    .from(meetings)
    .where(eq(meetings.projectId, projectId));

  const meetingIds = projectMeetings.map((m) => m.id);
  if (meetingIds.length === 0) return [];

  return db
    .select()
    .from(decisions)
    .where(inArray(decisions.meetingId, meetingIds))
    .orderBy(desc(decisions.createdAt));
}

export async function insertDecision(data: {
  id: string;
  meetingId: string;
  topicId?: string;
  statement: string;
  rationale?: string;
  dissenters?: string;
  citations?: string;
  status?: "active" | "revised" | "reversed";
  confidence?: number;
}) {
  await db.insert(decisions).values(data);
}

export async function updateDecisionStatus(id: string, status: "active" | "revised" | "reversed") {
  await db.update(decisions).set({ status }).where(eq(decisions.id, id));
}
