import { eq, and, desc } from "drizzle-orm";
import { db } from "../client";
import { files } from "../schema/files";
import { fileId as genFileId } from "@/lib/ids";

export async function listFilesByProject(projectId: string) {
  return db
    .select()
    .from(files)
    .where(eq(files.projectId, projectId))
    .orderBy(desc(files.createdAt));
}

export async function getLatestMaster(projectId: string) {
  const rows = await db
    .select()
    .from(files)
    .where(and(eq(files.projectId, projectId), eq(files.kind, "master")))
    .orderBy(desc(files.version))
    .limit(1);
  return rows[0] ?? null;
}

export async function upsertFileVersion(data: {
  projectId: string;
  meetingId?: string;
  kind: "master" | "summary" | "decisions" | "actions" | "risks" | "custom";
  title: string;
  content: string;
  promptVersion?: string;
}) {
  // Find existing file of this kind for this project
  const existing = await db
    .select()
    .from(files)
    .where(
      and(
        eq(files.projectId, data.projectId),
        eq(files.kind, data.kind),
        eq(files.title, data.title),
      ),
    )
    .orderBy(desc(files.version))
    .limit(1);

  const version = existing[0] ? (existing[0].version ?? 0) + 1 : 1;
  const id = genFileId();

  await db.insert(files).values({
    id,
    projectId: data.projectId,
    meetingId: data.meetingId ?? null,
    kind: data.kind,
    title: data.title,
    content: data.content,
    version,
    promptVersion: data.promptVersion ?? null,
  });

  return id;
}

export async function createFile(data: {
  projectId: string;
  meetingId?: string;
  kind: "master" | "summary" | "decisions" | "actions" | "risks" | "custom";
  title: string;
  content: string;
}) {
  const id = genFileId();
  await db.insert(files).values({
    id,
    projectId: data.projectId,
    meetingId: data.meetingId ?? null,
    kind: data.kind,
    title: data.title,
    content: data.content,
  });
  return id;
}

export async function updateFile(id: string, data: { title?: string; content?: string }) {
  await db.update(files).set(data).where(eq(files.id, id));
}

export async function deleteFile(id: string) {
  await db.delete(files).where(eq(files.id, id));
}
