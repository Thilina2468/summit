import { GoogleGenAI } from "@google/genai";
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
  recapPrompt,
} from "./prompts";
import { env } from "@/lib/env";
import { zodToJsonSchema } from "zod-to-json-schema";
import { InsightsResultSchema, TopicTagsSchema, TranscriptResultSchema } from "./schemas";

const RETRYABLE = new Set([429, 500, 503, 504]);

type ModelTier = "flash" | "pro" | "flash-lite" | "embedding";

const MODEL_IDS: Record<ModelTier, string> = {
  flash: "gemini-2.5-flash",
  pro: "gemini-2.5-pro",
  "flash-lite": "gemini-2.5-flash-lite",
  embedding: "gemini-embedding-001",
};

function getClient(): GoogleGenAI {
  if (!env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is required when AI_PROVIDER=gemini");
  }
  return new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
}

async function callWithRetry<T>(fn: () => Promise<T>, maxRetries = 5): Promise<T> {
  let delay = 1000;
  let lastErr: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = (err as { status?: number }).status;
      if (status !== undefined && !RETRYABLE.has(status)) throw err;
      if (attempt === maxRetries) throw err;

      const jitter = delay * 0.3 * Math.random();
      await new Promise((r) => setTimeout(r, delay + jitter));
      delay = Math.min(delay * 2, 32_000);
    }
  }
  throw lastErr;
}

async function generate(
  model: ModelTier,
  prompt: string,
  options?: { temperature?: number; jsonSchema?: object },
): Promise<string> {
  const ai = getClient();
  const config: Record<string, unknown> = {};
  if (options?.temperature !== undefined) config.temperature = options.temperature;
  if (options?.jsonSchema) {
    config.responseMimeType = "application/json";
    config.responseSchema = options.jsonSchema;
  }

  const res = await callWithRetry(() =>
    ai.models.generateContent({
      model: MODEL_IDS[model],
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config,
    }),
  );

  return res.text ?? "";
}

function parseJSON<T>(text: string, fallback: T): T {
  try {
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    const cleaned = jsonMatch ? jsonMatch[1]!.trim() : text.trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

export class GeminiProvider implements AIProvider {
  readonly name = "gemini";

  async transcribe(audio: Buffer, mimeType: string): Promise<TranscriptResult> {
    const ai = getClient();
    const base64 = audio.toString("base64");

    const res = await callWithRetry(() =>
      ai.models.generateContent({
        model: MODEL_IDS.flash,
        contents: [
          {
            role: "user",
            parts: [
              { inlineData: { data: base64, mimeType } },
              {
                text: `Transcribe this audio with speaker diarization. For each segment provide startMs, endMs, speaker label, text, and confidence score.
Return JSON: { "segments": [{ "startMs": number, "endMs": number, "speaker": string, "text": string, "confidence": number }], "language": string, "durationMs": number }`,
              },
            ],
          },
        ],
        config: { responseMimeType: "application/json" },
      }),
    );

    return parseJSON(res.text ?? "", { segments: [] });
  }

  async redactPII(text: string): Promise<string> {
    // Regex first
    let redacted = text
      .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, "<EMAIL>")
      .replace(/\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g, "<PHONE>")
      .replace(/\b\d{3}-\d{2}-\d{4}\b/g, "<SSN>")
      .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, "<CARD>");

    // Gemini refinement for names/addresses
    const refined = await generate("flash", redactPIIPrompt(redacted), { temperature: 0 });
    return refined || redacted;
  }

  async extractDecisions(segments: TranscriptSegment[]): Promise<ExtractedDecision[]> {
    const raw = await generate("flash", extractDecisionsPrompt(segments), { temperature: 0 });
    const parsed = parseJSON(raw, { decisions: [] });
    return (parsed as { decisions: ExtractedDecision[] }).decisions ?? [];
  }

  async extractActionItems(
    segments: TranscriptSegment[],
    speakers: string[],
  ): Promise<ExtractedActionItem[]> {
    const raw = await generate("flash", extractActionItemsPrompt(segments, speakers), {
      temperature: 0,
    });
    const parsed = parseJSON(raw, { actionItems: [] });
    return (parsed as { actionItems: ExtractedActionItem[] }).actionItems ?? [];
  }

  async extractHighlights(segments: TranscriptSegment[]): Promise<ExtractedHighlight[]> {
    const raw = await generate("flash", extractHighlightsPrompt(segments), { temperature: 0 });
    const parsed = parseJSON(raw, { highlights: [] });
    return (parsed as { highlights: ExtractedHighlight[] }).highlights ?? [];
  }

  async classifyTopics(segments: TranscriptSegment[]): Promise<string[]> {
    const raw = await generate("flash-lite", classifyTopicsPrompt(segments), { temperature: 0 });
    const parsed = parseJSON(raw, { topics: [] });
    return (parsed as { topics: string[] }).topics ?? [];
  }

  async summarize(
    segments: TranscriptSegment[],
    flavor: "short" | "detailed" | "bullet" | "executive",
  ): Promise<string> {
    return generate("flash", summarizePrompt(segments, flavor), { temperature: 0.3 });
  }

  async detectChanges(
    current: MeetingEntities,
    prior: MeetingEntities[],
  ): Promise<DetectedChange[]> {
    if (prior.length === 0) return [];
    const raw = await generate(
      "flash",
      detectChangesPrompt(
        JSON.stringify(current),
        prior.map((p) => JSON.stringify(p)),
      ),
      { temperature: 0 },
    );
    const parsed = parseJSON(raw, { changes: [] });
    return (parsed as { changes: DetectedChange[] }).changes ?? [];
  }

  async detectBlockers(
    segments: TranscriptSegment[],
    existingBlockers: Array<{ id: string; description: string }>,
  ): Promise<ExtractedBlocker[]> {
    const raw = await generate("flash", detectBlockersPrompt(segments, existingBlockers), {
      temperature: 0,
    });
    const parsed = parseJSON(raw, { blockers: [] });
    return (parsed as { blockers: ExtractedBlocker[] }).blockers ?? [];
  }

  async updateMaster(
    oldMaster: string,
    newEntities: MeetingEntities,
    context: string[],
  ): Promise<string> {
    return generate("flash", updateMasterPrompt(oldMaster, JSON.stringify(newEntities), context), {
      temperature: 0.3,
    });
  }

  async embed(texts: string[]): Promise<number[][]> {
    const ai = getClient();
    const res = await callWithRetry(() =>
      ai.models.embedContent({
        model: MODEL_IDS.embedding,
        contents: texts.map((t) => ({ parts: [{ text: t }] })),
        config: { taskType: "RETRIEVAL_DOCUMENT", outputDimensionality: 1536 },
      }),
    );

    // L2 normalize for cosine similarity
    return (res.embeddings ?? []).map((e) => {
      const v = e.values ?? [];
      const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
      return norm > 0 ? v.map((x) => x / norm) : v;
    });
  }

  chat(messages: ChatMessage[], context: string[]): ReadableStream<string> {
    const ai = getClient();
    const systemInstruction = `You are Summit, an AI meeting assistant. Use the following context to answer with citations.\n\nContext:\n${context.join("\n\n")}`;

    const contents = messages.map((m) => ({
      role: m.role === "assistant" ? "model" : m.role,
      parts: [{ text: m.content }],
    }));

    return new ReadableStream<string>({
      async start(controller) {
        try {
          const res = await ai.models.generateContentStream({
            model: MODEL_IDS.flash,
            contents,
            config: {
              systemInstruction,
              temperature: 0.7,
            },
          });

          for await (const chunk of res) {
            const text = chunk.text;
            if (text) controller.enqueue(text);
          }
          controller.close();
        } catch (err) {
          controller.error(err);
        }
      },
    });
  }

  async generateRecap(entities: MeetingEntities, tone?: string): Promise<string> {
    return generate("flash", recapPrompt(JSON.stringify(entities), tone), { temperature: 0.3 });
  }
}
