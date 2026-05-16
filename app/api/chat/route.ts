import { NextRequest } from 'next/server';
import { getAIProvider } from '@/lib/ai';
import { hybridSearch } from '@/lib/retrieval/hybrid';
import { formatContext } from '@/lib/retrieval/format';
import { getLatestMaster } from '@/db/queries/files';
import { appendMessage, getOrCreateDefaultConversation } from '@/db/queries/chat';
import { recordAICall } from '@/lib/ai/cost';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    projectId: string;
    message: string;
    conversationId?: string;
  };

  const { projectId, message } = body;
  if (!projectId || !message) {
    return new Response(JSON.stringify({ error: 'Missing projectId or message' }), {
      status: 400,
    });
  }

  // Get or create conversation
  const convId =
    body.conversationId ?? (await getOrCreateDefaultConversation(projectId));

  // Save user message
  await appendMessage({ conversationId: convId, role: 'user', content: message });

  // Retrieve context
  const retrieved = await hybridSearch(projectId, message, 8);
  const context = formatContext(retrieved);

  // Get master doc for system context
  const master = await getLatestMaster(projectId);
  if (master?.content) {
    context.unshift(`[Master Document]\n${master.content}`);
  }

  // Stream response
  const provider = getAIProvider();
  const chatStart = Date.now();
  const stream = provider.chat(
    [{ role: 'user', content: message }],
    context,
  );

  // Collect full response for saving
  let fullResponse = '';

  const encoder = new TextEncoder();
  const outputStream = new ReadableStream({
    async start(controller) {
      const reader = stream.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          fullResponse += value;
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text: value })}\n\n`));
        }
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();

        // Save assistant message + log cost
        await appendMessage({
          conversationId: convId,
          role: 'assistant',
          content: fullResponse,
        });
        await recordAICall({
          feature: 'chat',
          model: provider.name === 'gemini' ? 'gemini-2.5-flash' : 'qwen3:8b',
          latencyMs: Date.now() - chatStart,
        });
      } catch (err) {
        controller.error(err);
      }
    },
  });

  return new Response(outputStream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
