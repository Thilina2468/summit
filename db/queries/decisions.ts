import { eq, desc } from 'drizzle-orm';
import { db } from '../client';
import { decisions } from '../schema/decisions';

export async function listDecisionsByMeeting(meetingId: string) {
  return db.select().from(decisions).where(eq(decisions.meetingId, meetingId)).orderBy(desc(decisions.createdAt));
}

export async function listDecisionsByProject(projectId: string) {
  return db.all(
    db
      .select()
      .from(decisions)
      .where(
        eq(
          decisions.meetingId,
          db
            .select({ id: decisions.meetingId })
            .from(decisions)
            .limit(1) as unknown as string,
        ),
      ),
  );
}

export async function insertDecision(data: {
  id: string;
  meetingId: string;
  topicId?: string;
  statement: string;
  rationale?: string;
  dissenters?: string;
  citations?: string;
  status?: 'active' | 'revised' | 'reversed';
  confidence?: number;
}) {
  await db.insert(decisions).values(data);
}

export async function updateDecisionStatus(id: string, status: 'active' | 'revised' | 'reversed') {
  await db.update(decisions).set({ status }).where(eq(decisions.id, id));
}
