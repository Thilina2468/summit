import { eq, sql } from 'drizzle-orm';
import { db } from '../client';
import { topics, meetingTopics } from '../schema/topics';
import { topicId as genTopicId } from '@/lib/ids';

export async function listTopicsByProject(projectId: string) {
  return db.select().from(topics).where(eq(topics.projectId, projectId));
}

export async function findOrCreateTopic(projectId: string, name: string) {
  const existing = await db
    .select()
    .from(topics)
    .where(eq(topics.projectId, projectId))
    .limit(1);

  const found = existing.find((t) => t.name.toLowerCase() === name.toLowerCase());
  if (found) return found.id;

  const id = genTopicId();
  await db.insert(topics).values({ id, projectId, name });
  return id;
}

export async function linkMeetingTopic(meetingId: string, topicId: string) {
  await db.insert(meetingTopics).values({ meetingId, topicId }).onConflictDoNothing();
}
