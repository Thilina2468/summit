import { eq, desc, and } from 'drizzle-orm';
import { db } from '../client';
import { actionItems } from '../schema/action-items';

export async function listActionItemsByProject(
  projectId: string,
  filters?: { status?: string; owner?: string },
) {
  let query = db
    .select()
    .from(actionItems)
    .where(eq(actionItems.projectId, projectId))
    .orderBy(desc(actionItems.createdAt));

  return query;
}

export async function listActionItemsByMeeting(meetingId: string) {
  return db
    .select()
    .from(actionItems)
    .where(eq(actionItems.meetingId, meetingId))
    .orderBy(desc(actionItems.createdAt));
}

export async function insertActionItem(data: {
  id: string;
  meetingId: string;
  projectId: string;
  title: string;
  ownerSpeaker?: string;
  dueDate?: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  status?: 'open' | 'in_progress' | 'done' | 'cancelled';
  evidence?: string;
  confidence?: number;
}) {
  await db.insert(actionItems).values(data);
}

export async function updateActionItem(
  id: string,
  data: {
    status?: 'open' | 'in_progress' | 'done' | 'cancelled';
    ownerSpeaker?: string;
    dueDate?: string;
  },
) {
  await db.update(actionItems).set(data).where(eq(actionItems.id, id));
}
