import { eq, desc } from 'drizzle-orm';
import { db } from '../client';
import { conversations, messages } from '../schema/conversations';
import { conversationId as genConvId, messageId as genMsgId } from '@/lib/ids';

export async function listConversations(projectId: string) {
  return db
    .select()
    .from(conversations)
    .where(eq(conversations.projectId, projectId))
    .orderBy(desc(conversations.createdAt));
}

export async function getOrCreateDefaultConversation(projectId: string) {
  const existing = await db
    .select()
    .from(conversations)
    .where(eq(conversations.projectId, projectId))
    .limit(1);

  if (existing[0]) return existing[0].id;

  const id = genConvId();
  await db.insert(conversations).values({ id, projectId, title: 'General' });
  return id;
}

export async function getConversationMessages(conversationId: string) {
  return db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(messages.createdAt);
}

export async function appendMessage(data: {
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: string;
}) {
  const id = genMsgId();
  await db.insert(messages).values({ id, ...data });
  return id;
}
