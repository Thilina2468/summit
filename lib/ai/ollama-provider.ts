import type {
  AIProvider,
  TranscriptResult,
  TranscriptSegment,
  ExtractedDecision,
  ExtractedActionItem,
  ExtractedHighlight,
  ExtractedBlocker,
  DetectedChange,
  MeetingEntities,
  ChatMessage,
} from "./provider";
import {
  extractDecisionsPrompt,
  extractActionItemsPrompt,
  extractHighlightsPrompt,
  classifyTopicsPrompt,
  summarizePrompt,
  detectBlockersPrompt,
  detectChangesPrompt,
  updateMasterPrompt,
  redactPIIPrompt,
  chatSystemPrompt,
  recapPrompt,
} from "./prompts";
import { InsightsResultSchema, TopicTagsSchema, BlockerSchema, ChangeSchema } from "./schemas";
import { env } from "@/lib/env";
import { z } from "zod";

async function ollamaGenerate(
  prompt: string,
  options?: { model?: string; temperature?: number; format?: object },
): Promise<string> {
  const model = options?.model ?? env.OLLAMA_MODEL;
  const body: Record<string, unknown> = {
    model,
    prompt,
    stream: false,
    options: { temperature: options?.temperature ?? 0.3 },
  };
  if (options?.format) {
    body.format = options.format;
  }

  const res = await fetch(`${env.OLLAMA_BASE_URL}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`Ollama error ${res.status}: ${await res.text()}`);
  }

  const data = (await res.json()) as { response: string };
  return data.response;
}

async function ollamaChat(
  messages: Array<{ role: string; content: string }>,
  options?: { temperature?: number },
): Promise<ReadableStream<string>> {
  const res = await fetch(`${env.OLLAMA_BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: env.OLLAMA_MODEL,
      messages,
      stream: true,
      options: { temperature: options?.temperature ?? 0.7 },
    }),
  });

  if (!res.ok || !res.body) {
    throw new Error(`Ollama chat error ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();

  return new ReadableStream<string>({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        controller.close();
        return;
      }
      const text = decoder.decode(value, { stream: true });
      for (const line of text.split("\n")) {
        if (!line.trim()) continue;
        try {
          const parsed = JSON.parse(line) as { message?: { content?: string }; done?: boolean };
          if (parsed.message?.content) {
            controller.enqueue(parsed.message.content);
          }
          if (parsed.done) {
            controller.close();
            return;
          }
        } catch {
          // skip malformed lines
        }
      }
    },
  });
}

async function ollamaEmbed(texts: string[]): Promise<number[][]> {
  const res = await fetch(`${env.OLLAMA_BASE_URL}/api/embed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: env.OLLAMA_EMBED_MODEL,
      input: texts,
    }),
  });

  if (!res.ok) {
    throw new Error(`Ollama embed error ${res.status}: ${await res.text()}`);
  }

  const data = (await res.json()) as { embeddings: number[][] };
  return data.embeddings;
}

function parseJSON<T>(text: string, fallback: T): T {
  try {
    // Try to extract JSON from markdown code blocks
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    const cleaned = jsonMatch ? jsonMatch[1]!.trim() : text.trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

export class OllamaProvider implements AIProvider {
  readonly name = "ollama";

  async transcribe(_audio: Buffer, _mimeType: string): Promise<TranscriptResult> {
    // Ollama can't do STT. Return fixture data.
    // In real dev, use nodejs-whisper or provide pre-transcribed fixtures.
    const { default: fixture } = await import("./fixtures/transcript-kickoff.json");
    return fixture as TranscriptResult;
  }

  async redactPII(text: string): Promise<string> {
    // Regex first pass
    let redacted = text
      .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, "<EMAIL>")
      .replace(/\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g, "<PHONE>")
      .replace(/\b\d{3}-\d{2}-\d{4}\b/g, "<SSN>")
      .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, "<CARD>");

    return redacted;
  }

  async extractDecisions(segments: TranscriptSegment[]): Promise<ExtractedDecision[]> {
    const prompt = extractDecisionsPrompt(segments);
    const raw = await ollamaGenerate(prompt, { temperature: 0 });
    const parsed = parseJSON(raw, { decisions: [] });
    return (parsed as { decisions: ExtractedDecision[] }).decisions ?? [];
  }

  async extractActionItems(
    segments: TranscriptSegment[],
    speakers: string[],
  ): Promise<ExtractedActionItem[]> {
    const prompt = extractActionItemsPrompt(segments, speakers);
    const raw = await ollamaGenerate(prompt, { temperature: 0 });
    const parsed = parseJSON(raw, { actionItems: [] });
    return (parsed as { actionItems: ExtractedActionItem[] }).actionItems ?? [];
  }

  async extractHighlights(segments: TranscriptSegment[]): Promise<ExtractedHighlight[]> {
    const prompt = extractHighlightsPrompt(segments);
    const raw = await ollamaGenerate(prompt, { temperature: 0 });
    const parsed = parseJSON(raw, { highlights: [] });
    return (parsed as { highlights: ExtractedHighlight[] }).highlights ?? [];
  }

  async classifyTopics(segments: TranscriptSegment[]): Promise<string[]> {
    const prompt = classifyTopicsPrompt(segments);
    const raw = await ollamaGenerate(prompt, { temperature: 0 });
    const parsed = parseJSON(raw, { topics: [] });
    return (parsed as { topics: string[] }).topics ?? [];
  }

  async summarize(
    segments: TranscriptSegment[],
    flavor: "short" | "detailed" | "bullet" | "executive",
  ): Promise<string> {
    const prompt = summarizePrompt(segments, flavor);
    return ollamaGenerate(prompt, { temperature: 0.3 });
  }

  async detectChanges(
    current: MeetingEntities,
    prior: MeetingEntities[],
  ): Promise<DetectedChange[]> {
    if (prior.length === 0) return [];
    const prompt = detectChangesPrompt(
      JSON.stringify(current),
      prior.map((p) => JSON.stringify(p)),
    );
    const raw = await ollamaGenerate(prompt, { temperature: 0 });
    const parsed = parseJSON(raw, { changes: [] });
    return (parsed as { changes: DetectedChange[] }).changes ?? [];
  }

  async detectBlockers(
    segments: TranscriptSegment[],
    existingBlockers: Array<{ id: string; description: string }>,
  ): Promise<ExtractedBlocker[]> {
    const prompt = detectBlockersPrompt(segments, existingBlockers);
    const raw = await ollamaGenerate(prompt, { temperature: 0 });
    const parsed = parseJSON(raw, { blockers: [] });
    return (parsed as { blockers: ExtractedBlocker[] }).blockers ?? [];
  }

  async updateMaster(
    oldMaster: string,
    newEntities: MeetingEntities,
    context: string[],
  ): Promise<string> {
    const prompt = updateMasterPrompt(oldMaster, JSON.stringify(newEntities), context);
    return ollamaGenerate(prompt, { temperature: 0.3 });
  }

  async embed(texts: string[]): Promise<number[][]> {
    return ollamaEmbed(texts);
  }

  chat(messages: ChatMessage[], context: string[]): ReadableStream<string> {
    const systemMsg = {
      role: "system",
      content: `You are Summit, an AI meeting assistant. Use the following context to answer questions with citations.\n\nContext:\n${context.join("\n\n")}`,
    };

    const ollamaMessages = [
      systemMsg,
      ...messages.map((m) => ({ role: m.role, content: m.content })),
    ];

    // Return a stream that will be consumed
    let streamPromise: Promise<ReadableStream<string>> | null = null;

    return new ReadableStream<string>({
      start() {
        streamPromise = ollamaChat(ollamaMessages);
      },
      async pull(controller) {
        if (!streamPromise) {
          controller.close();
          return;
        }
        const stream = await streamPromise;
        streamPromise = null;
        const reader = stream.getReader();

        const pump = async () => {
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
            return;
          }
          controller.enqueue(value);
          await pump();
        };
        await pump();
      },
    });
  }

  async generateRecap(entities: MeetingEntities, tone?: string): Promise<string> {
    const prompt = recapPrompt(JSON.stringify(entities), tone);
    return ollamaGenerate(prompt, { temperature: 0.3 });
  }
}
