import Groq from "groq-sdk";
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

// Models — all free tier
const SMART = "llama-3.3-70b-versatile"; // 1,000 req/day — reasoning
const FAST = "llama-3.1-8b-instant"; // 14,400 req/day — cheap tasks
const WHISPER = "whisper-large-v3-turbo"; // 2,000 req/day — STT

function getClient(): Groq {
  return new Groq({ apiKey: env.GROQ_API_KEY });
}

async function chat(
  model: string,
  systemPrompt: string,
  userPrompt: string,
  options?: { temperature?: number; jsonMode?: boolean },
): Promise<string> {
  const groq = getClient();
  const res = await groq.chat.completions.create({
    model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    temperature: options?.temperature ?? 0.3,
    ...(options?.jsonMode ? { response_format: { type: "json_object" } } : {}),
  });
  return res.choices[0]?.message?.content ?? "";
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

export class GroqProvider implements AIProvider {
  readonly name = "groq";

  async transcribe(audio: Buffer, mimeType: string): Promise<TranscriptResult> {
    if (audio.length === 0) {
      // No audio — return fixture
      const { default: fixture } = await import("./fixtures/transcript-kickoff.json");
      return fixture as TranscriptResult;
    }

    const groq = getClient();

    // Convert Buffer to File for Groq SDK
    const file = new File([audio], "audio.webm", { type: mimeType });

    const res = await groq.audio.transcriptions.create({
      file,
      model: WHISPER,
      response_format: "verbose_json",
      timestamp_granularities: ["segment"],
    });

    // Map Whisper segments to our format
    const segments: TranscriptSegment[] = (
      (res as unknown as { segments?: Array<{ start: number; end: number; text: string }> })
        .segments ?? []
    ).map((seg, i) => ({
      id: "",
      startMs: Math.round(seg.start * 1000),
      endMs: Math.round(seg.end * 1000),
      speaker: `Speaker ${(i % 3) + 1}`, // Whisper doesn't diarize — basic rotation
      text: seg.text.trim(),
      confidence: 0.9,
    }));

    return {
      segments,
      language: (res as unknown as { language?: string }).language ?? "en",
      durationMs: segments.length > 0 ? segments[segments.length - 1]!.endMs : 0,
    };
  }

  async redactPII(text: string): Promise<string> {
    let redacted = text
      .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, "<EMAIL>")
      .replace(/\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g, "<PHONE>")
      .replace(/\b\d{3}-\d{2}-\d{4}\b/g, "<SSN>")
      .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, "<CARD>");
    return redacted;
  }

  async extractDecisions(segments: TranscriptSegment[]): Promise<ExtractedDecision[]> {
    const raw = await chat(
      SMART,
      "You extract structured JSON from meeting transcripts.",
      extractDecisionsPrompt(segments),
      { temperature: 0, jsonMode: true },
    );
    const parsed = parseJSON(raw, { decisions: [] });
    return (parsed as { decisions: ExtractedDecision[] }).decisions ?? [];
  }

  async extractActionItems(
    segments: TranscriptSegment[],
    speakers: string[],
  ): Promise<ExtractedActionItem[]> {
    const raw = await chat(
      SMART,
      "You extract structured JSON from meeting transcripts.",
      extractActionItemsPrompt(segments, speakers),
      { temperature: 0, jsonMode: true },
    );
    const parsed = parseJSON(raw, { actionItems: [] });
    return (parsed as { actionItems: ExtractedActionItem[] }).actionItems ?? [];
  }

  async extractHighlights(segments: TranscriptSegment[]): Promise<ExtractedHighlight[]> {
    const raw = await chat(
      SMART,
      "You extract structured JSON from meeting transcripts.",
      extractHighlightsPrompt(segments),
      { temperature: 0, jsonMode: true },
    );
    const parsed = parseJSON(raw, { highlights: [] });
    return (parsed as { highlights: ExtractedHighlight[] }).highlights ?? [];
  }

  async classifyTopics(segments: TranscriptSegment[]): Promise<string[]> {
    const raw = await chat(
      FAST,
      "You classify meeting topics. Return JSON only.",
      classifyTopicsPrompt(segments),
      { temperature: 0, jsonMode: true },
    );
    const parsed = parseJSON(raw, { topics: [] });
    return (parsed as { topics: string[] }).topics ?? [];
  }

  async summarize(
    segments: TranscriptSegment[],
    flavor: "short" | "detailed" | "bullet" | "executive",
  ): Promise<string> {
    return chat(FAST, "You are a meeting summarizer.", summarizePrompt(segments, flavor), {
      temperature: 0.3,
    });
  }

  async detectChanges(
    current: MeetingEntities,
    prior: MeetingEntities[],
  ): Promise<DetectedChange[]> {
    if (prior.length === 0) return [];
    const raw = await chat(
      SMART,
      "You detect changes between meetings. Return JSON only.",
      detectChangesPrompt(
        JSON.stringify(current),
        prior.map((p) => JSON.stringify(p)),
      ),
      { temperature: 0, jsonMode: true },
    );
    const parsed = parseJSON(raw, { changes: [] });
    return (parsed as { changes: DetectedChange[] }).changes ?? [];
  }

  async detectBlockers(
    segments: TranscriptSegment[],
    existingBlockers: Array<{ id: string; description: string }>,
  ): Promise<ExtractedBlocker[]> {
    const raw = await chat(
      FAST,
      "You detect blockers in meetings. Return JSON only.",
      detectBlockersPrompt(segments, existingBlockers),
      { temperature: 0, jsonMode: true },
    );
    const parsed = parseJSON(raw, { blockers: [] });
    return (parsed as { blockers: ExtractedBlocker[] }).blockers ?? [];
  }

  async updateMaster(
    oldMaster: string,
    newEntities: MeetingEntities,
    context: string[],
  ): Promise<string> {
    return chat(
      SMART,
      "You maintain a living project document.",
      updateMasterPrompt(oldMaster, JSON.stringify(newEntities), context),
      { temperature: 0.3 },
    );
  }

  async embed(texts: string[]): Promise<number[][]> {
    // Groq doesn't have a dedicated embedding model with good free limits
    // Use Gemini embedding-001 (free, separate quota) if available
    // Otherwise generate simple TF-IDF-style embeddings locally
    try {
      const { GoogleGenAI } = await import("@google/genai");
      if (env.GEMINI_API_KEY) {
        const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
        const res = await ai.models.embedContent({
          model: "gemini-embedding-001",
          contents: texts.map((t) => ({ parts: [{ text: t }] })),
          config: { taskType: "RETRIEVAL_DOCUMENT", outputDimensionality: 768 },
        });
        return (res.embeddings ?? []).map((e) => {
          const v = e.values ?? [];
          const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
          return norm > 0 ? v.map((x) => x / norm) : v;
        });
      }
    } catch {
      // Gemini not available — use local hash embeddings
    }

    // Fallback: deterministic hash-based embeddings (works for FTS-only search)
    return texts.map((text) => {
      const dim = 768;
      const vec = new Array(dim).fill(0);
      const words = text.toLowerCase().split(/\s+/);
      for (const word of words) {
        let hash = 0;
        for (let i = 0; i < word.length; i++) {
          hash = ((hash << 5) - hash + word.charCodeAt(i)) | 0;
        }
        const idx = Math.abs(hash) % dim;
        vec[idx] += 1;
      }
      const norm = Math.sqrt(vec.reduce((s: number, x: number) => s + x * x, 0));
      return norm > 0 ? vec.map((x: number) => x / norm) : vec;
    });
  }

  chat(messages: ChatMessage[], context: string[]): ReadableStream<string> {
    const groq = getClient();
    const systemMsg = `You are Summit, an AI meeting assistant. Use the following context to answer with citations [seg:id].\n\nContext:\n${context.join("\n\n")}`;

    return new ReadableStream<string>({
      async start(controller) {
        try {
          const stream = await groq.chat.completions.create({
            model: SMART,
            messages: [
              { role: "system", content: systemMsg },
              ...messages.map((m) => ({
                role: m.role as "user" | "assistant",
                content: m.content,
              })),
            ],
            temperature: 0.7,
            stream: true,
          });

          for await (const chunk of stream) {
            const text = chunk.choices[0]?.delta?.content;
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
    return chat(FAST, "You generate meeting recaps.", recapPrompt(JSON.stringify(entities), tone), {
      temperature: 0.3,
    });
  }
}
