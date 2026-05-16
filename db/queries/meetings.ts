import { eq, desc, and } from "drizzle-orm";
import { db } from "../client";
import { meetings } from "../schema/meetings";
import { meetingId as genMeetingId } from "@/lib/ids";

export async function listMeetingsByProject(projectId: string) {
  return db
    .select()
    .from(meetings)
    .where(eq(meetings.projectId, projectId))
    .orderBy(desc(meetings.createdAt));
}

export async function listAllMeetings() {
  return db.select().from(meetings).orderBy(desc(meetings.createdAt));
}

export async function getMeeting(id: string) {
  const rows = await db.select().from(meetings).where(eq(meetings.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function createMeeting(data: {
  projectId: string;
  title?: string;
  type?: "in_person" | "online";
}) {
  const id = genMeetingId();
  await db.insert(meetings).values({
    id,
    projectId: data.projectId,
    title: data.title ?? null,
    type: data.type ?? "in_person",
    status: "recording",
  });
  return id;
}

export async function updateMeetingStatus(
  id: string,
  status: "recording" | "processing" | "ready" | "failed",
  extra?: { durationSec?: number; audioKey?: string; recordedAt?: string },
) {
  await db
    .update(meetings)
    .set({ status, ...extra })
    .where(eq(meetings.id, id));
}

export async function deleteMeeting(id: string) {
  await db.delete(meetings).where(eq(meetings.id, id));
}
