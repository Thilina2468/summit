import { eq, and } from "drizzle-orm";
import { db } from "../client";
import { blockers } from "../schema/blockers";

export async function listOpenBlockers(projectId: string) {
  return db
    .select()
    .from(blockers)
    .where(and(eq(blockers.projectId, projectId), eq(blockers.status, "open")));
}

export async function listBlockersByMeeting(meetingId: string) {
  return db.select().from(blockers).where(eq(blockers.meetingId, meetingId));
}

export async function insertBlocker(data: {
  id: string;
  projectId: string;
  meetingId: string;
  description: string;
  owner?: string;
}) {
  await db.insert(blockers).values(data);
}

export async function resolveBlocker(id: string, resolutionMeetingId: string) {
  await db
    .update(blockers)
    .set({ status: "resolved", resolutionMeetingId })
    .where(eq(blockers.id, id));
}
