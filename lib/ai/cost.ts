import { db } from '@/db/client';
import { aiCalls } from '@/db/schema/ai-calls';
import { aiCallId } from '@/lib/ids';

export async function recordAICall(data: {
  feature: string;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  cachedTokens?: number;
  costUsd?: number;
  latencyMs: number;
  meetingId?: string;
}) {
  await db.insert(aiCalls).values({
    id: aiCallId(),
    feature: data.feature,
    model: data.model,
    inputTokens: data.inputTokens ?? 0,
    outputTokens: data.outputTokens ?? 0,
    cachedTokens: data.cachedTokens ?? 0,
    costUsd: data.costUsd ?? 0,
    latencyMs: data.latencyMs,
    meetingId: data.meetingId ?? null,
  });
}
