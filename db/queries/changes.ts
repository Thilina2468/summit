import { eq, desc } from 'drizzle-orm';
import { db } from '../client';
import { changes } from '../schema/changes';

export async function listChangesByProject(projectId: string) {
  return db
    .select()
    .from(changes)
    .where(eq(changes.projectId, projectId))
    .orderBy(desc(changes.createdAt));
}

export async function listChangesByMeeting(meetingId: string) {
  return db
    .select()
    .from(changes)
    .where(eq(changes.meetingId, meetingId))
    .orderBy(desc(changes.createdAt));
}

export async function insertChange(data: {
  id: string;
  projectId: string;
  meetingId: string;
  kind: string;
  entityType: string;
  entityId: string;
  description: string;
  beforeSnapshot?: string;
  afterSnapshot?: string;
}) {
  await db.insert(changes).values(data);
}
