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
    return new Response(JSON.stringify({ error: 'Missing projectId or message' }), { status: 400 });
  }

  console.log(`\n💬 CHAT — project: ${projectId.slice(0, 16)}… | "${message.slice(0, 60)}${message.length > 60 ? '…' : ''}"`);

  const convId = body.conversationId ?? (await getOrCreateDefaultConversation(projectId));
  await appendMessage({ conversationId: convId, role: 'user', content: message });

  // Retrieve context
  const retrieveStart = Date.now();
  const retrieved = await hybridSearch(projectId, message, 8);
  const context = formatContext(retrieved);
  console.log(`   🔍 Retrieved ${retrieved.length} segments in ${Date.now() - retrieveStart}ms (FTS${retrieved.some(r => r.score > 0.01) ? ' + vector' : ' only'})`);

  const master = await getLatestMaster(projectId);
  if (master?.content) {
    context.unshift(`[Master Document]\n${master.content}`);
    console.log(`   📄 Master doc loaded (${master.content.length} chars)`);
  }

  const provider = getAIProvider();
  const chatStart = Date.now();
  console.log(`   🤖 Streaming from ${provider.name}…`);

  const stream = provider.chat([{ role: 'user', content: message }], context);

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

        const latency = Date.now() - chatStart;
        await appendMessage({ conversationId: convId, role: 'assistant', content: fullResponse });
        await recordAICall({ feature: 'chat', model: provider.name === 'groq' ? 'llama-3.3-70b' : provider.name === 'gemini' ? 'gemini-2.5-flash' : 'qwen3:8b', latencyMs: latency });

        console.log(`   ✅ Response: ${fullResponse.length} chars in ${latency}ms`);
        console.log(`   📝 "${fullResponse.slice(0, 100)}${fullResponse.length > 100 ? '…' : ''}"`);
      } catch (err) {
        console.error(`   ❌ Chat error: ${err}`);
        controller.error(err);
      }
    },
  });

  return new Response(outputStream, {
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' },
  });
}
