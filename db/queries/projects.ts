import { eq, desc, sql } from "drizzle-orm";
import { db } from "../client";
import { projects } from "../schema/projects";
import { meetings } from "../schema/meetings";
import { projectId } from "@/lib/ids";

export async function listProjects(category?: string) {
  const base = db
    .select({
      id: projects.id,
      name: projects.name,
      category: projects.category,
      description: projects.description,
      createdAt: projects.createdAt,
      meetingCount:
        sql<number>`(SELECT COUNT(*) FROM meetings WHERE meetings.project_id = projects.id)`.as(
          "meeting_count",
        ),
      lastMeetingAt: sql<
        string | null
      >`(SELECT MAX(created_at) FROM meetings WHERE meetings.project_id = projects.id)`.as(
        "last_meeting_at",
      ),
    })
    .from(projects)
    .orderBy(desc(projects.createdAt));

  if (category && category !== "all") {
    return base.where(eq(projects.category, category));
  }
  return base;
}

export async function getProject(id: string) {
  const rows = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function createProject(data: {
  name: string;
  category?: string;
  description?: string;
}) {
  const id = projectId();
  await db.insert(projects).values({
    id,
    name: data.name,
    category: (data.category as "saas" | "media" | "web-service" | "other") ?? "other",
    description: data.description ?? null,
  });
  return id;
}

export async function updateProject(
  id: string,
  data: { name?: string; category?: string; description?: string },
) {
  await db.update(projects).set(data).where(eq(projects.id, id));
}

export async function deleteProject(id: string) {
  await db.delete(projects).where(eq(projects.id, id));
}
