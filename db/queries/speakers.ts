import { eq, and } from "drizzle-orm";
import { db } from "../client";
import { speakers } from "../schema/speakers";
import { speakerId as genSpeakerId } from "@/lib/ids";

export async function listSpeakersByProject(projectId: string) {
  return db.select().from(speakers).where(eq(speakers.projectId, projectId));
}

export async function upsertSpeaker(data: {
  projectId: string;
  label: string;
  talkMs: number;
  turns: number;
}) {
  const existing = await db
    .select()
    .from(speakers)
    .where(and(eq(speakers.projectId, data.projectId), eq(speakers.label, data.label)))
    .limit(1);

  if (existing[0]) {
    await db
      .update(speakers)
      .set({
        totalTalkMs: (existing[0].totalTalkMs ?? 0) + data.talkMs,
        turnCount: (existing[0].turnCount ?? 0) + data.turns,
      })
      .where(eq(speakers.id, existing[0].id));
    return existing[0].id;
  }

  const id = genSpeakerId();
  await db.insert(speakers).values({
    id,
    projectId: data.projectId,
    label: data.label,
    totalTalkMs: data.talkMs,
    turnCount: data.turns,
  });
  return id;
}
