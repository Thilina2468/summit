# Gemini Integration

This document is the definitive engineering reference for how **InsightLoop** uses Google Gemini. InsightLoop is an AI meeting intelligence platform built on Next.js 15, TypeScript, Drizzle/Neon, Trigger.dev for background jobs, Deepgram for primary speech-to-text, and Cloudflare R2 for object storage. Gemini powers the higher-order intelligence layer: summarization, decision extraction, action item extraction, semantic search, judge-graded RAG synthesis, multimodal video understanding, live assistance, and content generation.

All Gemini access goes through the official unified TypeScript SDK `@google/genai`. The API key is `GEMINI_API_KEY`, loaded from server-only environment via Zod-validated `apps/web/lib/env.ts`. **No Gemini call ever happens client-side.** Every model call is wrapped by our `geminiClient` in `packages/ai/src/client.ts`, which centralizes retries, model fallback, cache management, and cost telemetry.

This document is organized as 20 numbered sections covering every Gemini feature we use, followed by architectural patterns and edge case guidance. Read sections 1, 7, 8, 14, and 19 first if you are integrating a new feature — they cover the conventions you must follow.

---

## 1. SDK setup & environment

We use the unified `@google/genai` SDK, not the legacy `@google/generative-ai` package. The unified SDK supports the Gemini Developer API and Vertex AI with one interface, and ships first-class support for Files, Caches, Batches, Live, and Embeddings.

```bash
pnpm add @google/genai zod zod-to-json-schema
```

The SDK is **server-only**. Never bundle it into a client component or route handler that returns it to the browser. We enforce this at the import layer:

```ts
// packages/ai/src/client.ts
import "server-only";
import { GoogleGenAI } from "@google/genai";
import { env } from "@insightloop/web/lib/env";

export const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
```

The environment variable is validated in `apps/web/lib/env.ts`:

```ts
import { z } from "zod";

const EnvSchema = z.object({
  GEMINI_API_KEY: z.string().min(20),
  GEMINI_DEFAULT_MODEL: z
    .enum(["gemini-2.5-pro", "gemini-2.5-flash", "gemini-2.5-flash-lite"])
    .default("gemini-2.5-flash"),
  NODE_ENV: z.enum(["development", "test", "production"]),
});

export const env = EnvSchema.parse(process.env);
```

The full client skeleton — used by every feature in this doc — lives in `packages/ai/src/client.ts`:

```ts
// packages/ai/src/client.ts
import "server-only";
import { GoogleGenAI, type GenerateContentResponse } from "@google/genai";
import { env } from "@insightloop/web/lib/env";
import { recordAiCall } from "./telemetry";
import { sleep, isRetryable, jitter } from "./util";

export const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

interface CallOptions {
  feature: string; // e.g. 'extractActionItems'
  meetingId?: string;
  timeoutMs?: number; // default 30_000, 120_000 for Pro long-context
  maxRetries?: number; // default 5
  fallbackModel?: string; // e.g. fallback Pro -> Flash on 503
}

export async function callGemini<T extends GenerateContentResponse>(
  fn: () => Promise<T>,
  opts: CallOptions,
): Promise<T> {
  const started = Date.now();
  const timeout = opts.timeoutMs ?? 30_000;
  const max = opts.maxRetries ?? 5;
  let delay = 1000;
  let lastErr: unknown;

  for (let attempt = 0; attempt <= max; attempt++) {
    try {
      const result = await Promise.race([
        fn(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("GEMINI_TIMEOUT")), timeout),
        ),
      ]);
      await recordAiCall({
        feature: opts.feature,
        meetingId: opts.meetingId,
        durationMs: Date.now() - started,
        usage: result.usageMetadata,
        attempt,
      });
      return result;
    } catch (err) {
      lastErr = err;
      if (!isRetryable(err) || attempt === max) break;
      await sleep(jitter(delay, 0.3));
      delay = Math.min(delay * 2, 32_000);
    }
  }
  throw lastErr;
}
```

Every feature below assumes this client wrapper. Direct calls to `ai.models.generateContent` outside `callGemini` are flagged by ESLint and rejected at code review.

---

## 2. Model catalog

The exact model IDs used in InsightLoop, their modalities, and where they are wired in.

| Model ID                 | Modality                       | Context                    | Output cap         | InsightLoop use                                                         | Tier      |
| ------------------------ | ------------------------------ | -------------------------- | ------------------ | ----------------------------------------------------------------------- | --------- |
| `gemini-2.5-pro`         | text, image, audio, video, PDF | 1M                         | 65K                | Canonical extraction pass, decisions, deep RAG synthesis, judge-grading | Premium   |
| `gemini-2.5-flash`       | text, image, audio, video      | 1M                         | 65K                | Follow-up Q&A, RAG synthesis, default chat, summary refinement          | Standard  |
| `gemini-2.5-flash-lite`  | text, image, audio             | 1M                         | 64K                | Owner resolution, classification, simple extraction, dedupe             | Cheap     |
| `gemini-embedding-001`   | text                           | 2,048 tok input            | 3072d (Matryoshka) | Chunk + query embeddings for pgvector                                   | Embedding |
| `gemini-2.5-flash-live`  | audio + video stream           | streaming                  | streaming          | Live meeting assistant (v2)                                             | Live      |
| `gemini-2.5-flash-image` | image gen + edit               | text + up to 14 ref images | image              | Meeting infographics, hero cards                                        | Image     |
| `gemini-2.5-flash-tts`   | text → audio                   | 8K tokens                  | PCM 24kHz          | Audio digest "listen on commute"                                        | TTS       |

Model selection per feature lives in `packages/ai/src/models.ts`. Never hardcode a model ID inside a prompt module — always look it up via `MODELS_BY_TASK`. This makes the migration to `gemini-3.x` a single-file change.

---

## 3. File API — uploading meeting media

The Gemini Files API accepts up to **2 GB per file**, with a **20 GB per-project storage pool** and a **48-hour TTL** before automatic deletion. We treat the Files API as scratch space, never as canonical storage. The original meeting media always lives in Cloudflare R2 with our own lifecycle policies.

The flow:

1. Trigger.dev job pulls the canonical MP4 from R2.
2. Streams it to the Files API.
3. References the returned `file.uri` in `generateContent`.
4. On 48h expiry, the next analysis re-uploads from R2.

```ts
// packages/ai/src/files.ts
import "server-only";
import { ai } from "./client";
import { Readable } from "node:stream";

export async function uploadMeetingMedia(opts: {
  r2Stream: Readable;
  mimeType: "video/mp4" | "audio/mpeg" | "audio/wav";
  displayName: string;
}) {
  const file = await ai.files.upload({
    file: opts.r2Stream,
    config: { mimeType: opts.mimeType, displayName: opts.displayName },
  });

  // Files transition through PROCESSING -> ACTIVE. Wait before generateContent.
  let current = file;
  while (current.state === "PROCESSING") {
    await new Promise((r) => setTimeout(r, 2000));
    current = await ai.files.get({ name: current.name! });
  }
  if (current.state !== "ACTIVE") {
    throw new Error(`File upload failed: state=${current.state}`);
  }
  return current;
}

export async function analyzeUploadedVideo(fileUri: string, mimeType: string) {
  return ai.models.generateContent({
    model: "gemini-2.5-pro",
    contents: [
      { fileData: { fileUri, mimeType } },
      { text: "Summarize the key decisions made in this meeting." },
    ],
  });
}
```

We persist `{ fileUri, expiresAt }` to the `media_uploads` table so the worker knows whether to re-upload before issuing the next analysis.

---

## 4. Multimodal video understanding

Gemini natively ingests video. Default frame sampling is **1 fps**, low-resolution mode is **0.5 fps**. The default mode supports up to **1 hour** of video per prompt, low-res supports up to **3 hours**. Token cost is approximately **300 tokens per second of video** in default mode and **100 tokens per second** in low-res. Timestamp references use `MM:SS` (or `HH:MM:SS` past one hour).

For InsightLoop, default-resolution video understanding is reserved for short demos and screen-share clips. For full meeting playback, we operate on the Deepgram transcript and only pass video when the user explicitly invokes "Watch with me" or asks visually grounded questions like "show me the moment Sarah held up the prototype."

```ts
// packages/ai/src/video.ts
import "server-only";
import { ai } from "./client";
import { callGemini } from "./client";

export async function extractVideoHighlights(fileUri: string, mode: "default" | "low") {
  const res = await callGemini(
    () =>
      ai.models.generateContent({
        model: "gemini-2.5-pro",
        contents: [
          {
            fileData: { fileUri, mimeType: "video/mp4" },
            videoMetadata: { fps: mode === "low" ? 0.5 : 1 },
          },
          {
            text: `Identify 5-8 highlight moments. For each return:
- timestamp in MM:SS format
- 1-sentence headline
- why it matters (1-2 sentences)
Output JSON array.`,
          },
        ],
        config: { responseMimeType: "application/json" },
      }),
    { feature: "video.highlights", timeoutMs: 120_000 },
  );
  return JSON.parse(res.text!);
}
```

Long-form (over one hour) meetings always use `fps: 0.5`. We track per-meeting video-token spend in the `ai_calls` audit table because video tokens dominate Gemini costs when invoked.

---

## 5. Multimodal audio understanding

Gemini accepts up to **9.5 hours of audio per prompt**. Tokenization is roughly **32 tokens per second**, or about **1,920 tokens per minute**. Gemini can transcribe natively, but **its speaker diarization is weak**, which is why InsightLoop uses Deepgram Nova for the primary transcript with word-level speaker turns. Gemini audio is reserved for **non-textual** signals — tone, sarcasm, hesitation, laughter, talk-over detection — and short re-analysis passes where re-running Deepgram is overkill.

```ts
// packages/ai/src/audio.ts
import "server-only";
import { ai, callGemini } from "./client";

export async function analyzeAudioTone(fileUri: string) {
  const res = await callGemini(
    () =>
      ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          { fileData: { fileUri, mimeType: "audio/mpeg" } },
          {
            text: `Listen to this short clip. Identify:
- emotional tone (calm, frustrated, excited, dismissive, uncertain)
- moments of hesitation (with approximate MM:SS)
- any sarcasm or rhetorical questions
Return JSON.`,
          },
        ],
        config: { responseMimeType: "application/json" },
      }),
    { feature: "audio.tone" },
  );
  return JSON.parse(res.text!);
}
```

For long meetings, we chunk audio at the 30-minute boundary aligned to Deepgram-detected silence windows and run Gemini per chunk only when a user requests "tone analysis" on a specific span.

---

## 6. Long context (1M tokens)

Both `gemini-2.5-pro` and `gemini-2.5-flash` advertise a 1M-token context window. **Pricing tiers cross at 200K input tokens** — beyond 200K input, the per-token price roughly doubles on Pro. InsightLoop's heuristic:

- **Text transcript is 5–10× cheaper than raw audio.** Always prefer the Deepgram transcript if the question is textual.
- **Send raw audio only when** the question is acoustic (tone, prosody, music, overlapping speech) or when the user explicitly asks Gemini to re-transcribe.
- For meetings over 200K tokens of transcript, route through Pro with explicit cache to amortize.

```ts
// packages/ai/src/longContext.ts
import "server-only";
import { ai, callGemini } from "./client";

export async function summarizeLongTranscript(transcript: string, meetingId: string) {
  return callGemini(
    () =>
      ai.models.generateContent({
        model: "gemini-2.5-pro",
        contents: [
          { text: "You are an executive briefing assistant." },
          { text: `Transcript of a 4-hour strategy meeting:\n\n${transcript}` },
          { text: "Produce a one-page exec summary with 5 decisions and 7 risks." },
        ],
        config: {
          thinkingConfig: { thinkingBudget: -1 },
          maxOutputTokens: 8192,
        },
      }),
    { feature: "longContext.execSummary", meetingId, timeoutMs: 120_000 },
  );
}
```

We `countTokens` (section 20 / edge cases) before submitting any context that might exceed 200K so the dispatcher can route to cached-prefix mode automatically.

---

## 7. Context caching — the biggest cost lever

Context caching is the single largest cost optimization in InsightLoop. There are two modes:

- **Implicit caching** — on by default for all Gemini 2.5 models since May 2025. Repeated prefix tokens (same content prefix sent within a short window) are billed at **75% off**. Track `usageMetadata.cachedContentTokenCount` to verify hits.
- **Explicit caching** — created via `ai.caches.create({...})` with a system instruction and content body. Minimum token thresholds: **1,024 tokens for Flash**, **4,096 tokens for Pro**. Default TTL is **1 hour**, configurable up to weeks. You reference the cache by name in `generateContent`.

**InsightLoop pattern**: when a meeting is ingested, the worker uploads media via Files API (section 3), then immediately creates an **explicit cache with TTL=8h** containing the system instruction, transcript, and media reference. Subsequent extraction passes — summary, action items, decisions, risks, highlights, follow-up questions — all reference the cache. Eight hours covers the burst window when users are actively reading their post-meeting recap and asking follow-ups.

```ts
// packages/ai/src/cache.ts
import "server-only";
import { ai } from "./client";

export async function createMeetingCache(opts: {
  fileUri: string;
  mimeType: string;
  transcript: string;
  meetingId: string;
}) {
  const cache = await ai.caches.create({
    model: "gemini-2.5-pro",
    config: {
      displayName: `meeting:${opts.meetingId}`,
      systemInstruction:
        "You are InsightLoop, an expert meeting analyst. Always cite timestamps when referring to spoken content.",
      contents: [
        { fileData: { fileUri: opts.fileUri, mimeType: opts.mimeType } },
        { text: `Full transcript:\n\n${opts.transcript}` },
      ],
      ttl: "28800s", // 8 hours
    },
  });
  return cache;
}

export async function runWithCache(cacheName: string, userPrompt: string) {
  return ai.models.generateContent({
    model: "gemini-2.5-pro",
    contents: [{ text: userPrompt }],
    config: { cachedContent: cacheName },
  });
}
```

Every response is inspected for `usageMetadata.cachedContentTokenCount`. The audit table column `cached_tokens` powers a Grafana panel that shows our cache hit rate by feature. If a feature drops below 60% hit rate we investigate prefix drift (often a non-deterministic system instruction or rotating timestamp).

---

## 8. Structured output with Zod schemas

Every extraction in InsightLoop returns typed JSON. We define the canonical types in Zod, generate JSON Schema with `zod-to-json-schema`, and pass it to Gemini as `responseSchema`. Gemini honors the schema during decoding, so the response is parseable JSON in the vast majority of cases.

```ts
// packages/ai/src/schemas/actionItem.ts
import { z } from "zod";

export const ActionItemSchema = z.object({
  title: z.string().min(3).max(140),
  ownerSpeakerId: z.string().nullable(),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  confidence: z.number().min(0).max(1),
  evidence: z.object({
    quote: z.string(),
    startMs: z.number().int().nonnegative(),
    endMs: z.number().int().nonnegative(),
  }),
});

export const ActionItemListSchema = z.object({
  items: z.array(ActionItemSchema).max(50),
});

export type ActionItem = z.infer<typeof ActionItemSchema>;
```

```ts
// packages/ai/src/extract/actionItems.ts
import "server-only";
import { zodToJsonSchema } from "zod-to-json-schema";
import { ai, callGemini } from "../client";
import { ActionItemListSchema } from "../schemas/actionItem";
import { actionItemsPrompt } from "../prompts/actionItems";

export async function extractActionItems(cacheName: string, meetingId: string) {
  const schema = zodToJsonSchema(ActionItemListSchema, { target: "openApi3" });

  const res = await callGemini(
    () =>
      ai.models.generateContent({
        model: "gemini-2.5-pro",
        contents: [{ text: actionItemsPrompt() }],
        config: {
          cachedContent: cacheName,
          responseMimeType: "application/json",
          responseSchema: schema,
          thinkingConfig: { thinkingBudget: -1 },
        },
      }),
    { feature: "extract.actionItems", meetingId },
  );

  const parsed = ActionItemListSchema.parse(JSON.parse(res.text!));
  return parsed.items;
}
```

If the Zod parse fails, the wrapper retries once with a stricter prompt suffix that lists the offending field names. After two failures we surface a `GeminiSchemaError` and the job lands in the dead-letter queue for manual review.

---

## 9. Function calling (tool use)

Gemini supports function calling via OpenAPI declarations. Modes:

- `AUTO` — model decides whether to call a tool (default).
- `ANY` — model must call exactly one of the declared tools.
- `NONE` — disables tool calling for this turn.
- `VALIDATED` — model output is checked against the OpenAPI schema before being returned.

Gemini supports **parallel function calls** (multiple tools in one turn) and **compositional calls** (chains where one tool result feeds the next). InsightLoop registers four tools in the post-meeting assistant:

- `createJiraTicket(title, description, assignee, priority)` — push an action item to Jira.
- `notifySlack(channelId, blocks)` — send a digest.
- `scheduleFollowup(meetingId, when, attendees)` — book the follow-up on the user's calendar.
- `searchPriorMeetings(query, fromDate, toDate)` — RAG against the user's history.

```ts
// packages/ai/src/tools/declarations.ts
import { Type } from "@google/genai";

export const toolDeclarations = [
  {
    name: "createJiraTicket",
    description: "Create a Jira ticket for an action item.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        description: { type: Type.STRING },
        assignee: { type: Type.STRING, description: "Jira username or email" },
        priority: { type: Type.STRING, enum: ["Low", "Medium", "High", "Critical"] },
      },
      required: ["title", "description"],
    },
  },
  {
    name: "searchPriorMeetings",
    description: "Search the user prior meetings by semantic query.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING },
        fromDate: { type: Type.STRING, description: "ISO date YYYY-MM-DD" },
        toDate: { type: Type.STRING, description: "ISO date YYYY-MM-DD" },
      },
      required: ["query"],
    },
  },
];
```

```ts
// packages/ai/src/tools/loop.ts
import "server-only";
import { ai, callGemini } from "../client";
import { toolDeclarations } from "./declarations";
import { runTool } from "./runtime";

export async function chat(userMessage: string, history: any[]) {
  const contents = [...history, { role: "user", parts: [{ text: userMessage }] }];

  while (true) {
    const res = await callGemini(
      () =>
        ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents,
          config: {
            tools: [{ functionDeclarations: toolDeclarations }],
            toolConfig: { functionCallingConfig: { mode: "AUTO" } },
          },
        }),
      { feature: "chat.tools" },
    );

    const calls = res.functionCalls ?? [];
    if (calls.length === 0) return { reply: res.text, history: contents };

    contents.push({ role: "model", parts: res.candidates![0].content!.parts! });
    for (const call of calls) {
      const result = await runTool(call.name!, call.args!);
      contents.push({
        role: "tool",
        parts: [{ functionResponse: { name: call.name!, response: result } }],
      });
    }
  }
}
```

Tools execute through a server-side `runTool` registry that enforces per-user RBAC, audits each call, and rate-limits external API hits.

---

## 10. Code execution

Gemini 2.5 ships a **built-in Python sandbox**. The model can write and run Python with `matplotlib`, `pandas`, and `numpy` pre-installed. Execution is capped at **30 seconds** with **5 self-correcting retries** if the code raises. Plots are returned as inline image parts.

InsightLoop uses code execution for **progress timeline charts**. Given an action-item history (created / completed / overdue counts), Gemini writes matplotlib code that produces a bar chart embedded directly in the meeting recap PDF.

```ts
// packages/ai/src/charts/progressTimeline.ts
import "server-only";
import { ai, callGemini } from "../client";

export async function progressTimelineChart(
  history: {
    date: string;
    created: number;
    completed: number;
    overdue: number;
  }[],
) {
  const res = await callGemini(
    () =>
      ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          { text: "Plot a stacked bar chart of action item flow." },
          { text: JSON.stringify(history) },
          {
            text: 'Use matplotlib. X axis = date. Three stacks: created, completed, overdue. Title: "Action Items Over Time".',
          },
        ],
        config: { tools: [{ codeExecution: {} }] },
      }),
    { feature: "charts.progress" },
  );

  // The image bytes arrive as inline_data parts on the final candidate.
  const parts = res.candidates![0].content!.parts!;
  const image = parts.find((p) => p.inlineData?.mimeType?.startsWith("image/"));
  return image?.inlineData;
}
```

The PNG bytes are uploaded to R2 and referenced in the rendered PDF via signed URL.

---

## 11. Grounding with Google Search

Gemini can ground answers in fresh Google Search results by attaching `tools: [{ googleSearch: {} }]`. The response includes `groundingMetadata.groundingChunks` (the cited web pages) and `groundingSupports` (which spans of the answer they support). We render citations as inline footnotes.

InsightLoop enables Search grounding only when the assistant detects an **external-fact question** — pricing of a competitor mentioned in the meeting, news related to a person named, or a regulatory reference. A lightweight Flash-Lite classifier in front of the chat router decides.

```ts
// packages/ai/src/grounding/search.ts
import "server-only";
import { ai, callGemini } from "../client";

export async function groundedAnswer(question: string) {
  const res = await callGemini(
    () =>
      ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [{ text: question }],
        config: { tools: [{ googleSearch: {} }] },
      }),
    { feature: "grounding.search" },
  );

  const meta = res.candidates![0].groundingMetadata;
  return {
    answer: res.text,
    citations: (meta?.groundingChunks ?? []).map((c, i) => ({
      n: i + 1,
      title: c.web?.title,
      url: c.web?.uri,
    })),
    supports: meta?.groundingSupports ?? [],
  };
}
```

The UI renders each support as a superscript that links to the corresponding citation. We never store the search result HTML — only the citation URL plus title.

---

## 12. Embeddings

`gemini-embedding-001` is a **Matryoshka** model: a single forward pass yields a 3072-dim vector that can be truncated to any prefix length and still retain useful structure. InsightLoop stores **1536-dim** vectors in pgvector to balance recall and storage. When truncating below 3072, **you must L2-normalize the resulting vector yourself** — the model only normalizes the full 3072-dim output.

Input limit is **2,048 tokens** per text. Task types control how the embedding is conditioned:

- `RETRIEVAL_DOCUMENT` — for stored chunks.
- `RETRIEVAL_QUERY` — for user queries against those chunks.
- `SEMANTIC_SIMILARITY` — symmetric similarity, no doc/query distinction.
- `CLUSTERING` — for k-means and HDBSCAN clustering jobs.

Batch endpoint runs at **50% off**.

```ts
// packages/ai/src/embed/chunks.ts
import "server-only";
import { ai, callGemini } from "../client";

function l2(v: number[]) {
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  return v.map((x) => x / n);
}

export async function embedDocumentChunks(chunks: { id: string; text: string }[]) {
  const res = await callGemini(
    () =>
      ai.models.embedContent({
        model: "gemini-embedding-001",
        contents: chunks.map((c) => ({ parts: [{ text: c.text }] })),
        config: { taskType: "RETRIEVAL_DOCUMENT", outputDimensionality: 1536 },
      }),
    { feature: "embed.documents" },
  );

  return chunks.map((c, i) => ({
    chunkId: c.id,
    vector: l2(res.embeddings![i].values!),
  }));
}

export async function embedQuery(q: string) {
  const res = await ai.models.embedContent({
    model: "gemini-embedding-001",
    contents: [{ parts: [{ text: q }] }],
    config: { taskType: "RETRIEVAL_QUERY", outputDimensionality: 1536 },
  });
  return l2(res.embeddings![0].values!);
}
```

Chunks are written to a `meeting_chunks` table with a `vector(1536)` pgvector column and HNSW index. Cosine similarity is computed via `<=>` operator in Drizzle raw SQL.

---

## 13. Batch API

For non-latency-sensitive work, the Batch API charges **50% of synchronous pricing**. SLA is **24 hours**, with a **48-hour hard timeout**. Job states are `PENDING → RUNNING → SUCCEEDED | FAILED | CANCELLED | EXPIRED`.

InsightLoop uses Batch for:

- **Nightly embedding backfills** — re-embedding the previous day's chunks when we ship a new chunking strategy or task-type config.
- **Eval runs** — replaying our golden set of 200 meetings against a new prompt or model.
- **Re-extraction on prompt updates** — when a structured extraction prompt is bumped, the whole archive is reprocessed in batch.

```ts
// packages/ai/src/batch/embedNightly.ts
import "server-only";
import { ai } from "../client";

export async function submitNightlyEmbeddingBatch(inputFileUri: string, webhookUrl: string) {
  const job = await ai.batches.create({
    model: "gemini-embedding-001",
    src: inputFileUri, // JSONL of {request: {contents: [...], config: {...}}}
    config: {
      displayName: `nightly-embeddings-${new Date().toISOString().slice(0, 10)}`,
    },
  });

  // Trigger.dev poll task watches batch state and POSTs to webhookUrl on terminal state.
  return job;
}
```

The Trigger.dev poller checks state every 60 seconds. On `SUCCEEDED`, the result JSONL is downloaded, parsed, vectors L2-normalized and upserted into pgvector. On `FAILED` or `EXPIRED`, we re-shard the input file and retry.

---

## 14. Thinking / reasoning

Gemini 2.5 models support an extended-thinking budget. The `thinkingConfig` object accepts:

- `thinkingBudget: -1` — dynamic, model decides.
- `thinkingBudget: 0` — disable thinking (Flash only; **Pro cannot disable**).
- `thinkingBudget: 128..32768` — fixed token budget.
- `includeThoughts: true` — return the thought summary as a separate part for auditing.

**InsightLoop policy** (`packages/ai/src/models.ts`):

| Task                      | Thinking                |
| ------------------------- | ----------------------- |
| Summary, decisions, risks | ON (`-1`)               |
| Judge grading             | ON (`-1`)               |
| Deep RAG synthesis        | ON (`-1`)               |
| Action item extraction    | ON (`8192`)             |
| Transcription cleanup     | OFF (`0`) on Flash      |
| Owner resolution          | OFF (`0`) on Flash-Lite |
| Classification            | OFF (`0`) on Flash-Lite |
| Embedding (n/a)           | n/a                     |

```ts
// packages/ai/src/models.ts
export const THINKING_BY_TASK = {
  "extract.summary": { thinkingBudget: -1, includeThoughts: false },
  "extract.decisions": { thinkingBudget: -1, includeThoughts: false },
  "extract.actionItems": { thinkingBudget: 8192, includeThoughts: false },
  "judge.grade": { thinkingBudget: -1, includeThoughts: true },
  "transcript.cleanup": { thinkingBudget: 0 },
  "owner.resolve": { thinkingBudget: 0 },
  "classify.topic": { thinkingBudget: 0 },
} as const;
```

`includeThoughts` is only enabled on judge runs, where we want auditable rationale stored alongside the score. Thought tokens are billed and recorded as `thoughtsTokenCount` in usage metadata.

---

## 15. Safety settings

Gemini applies safety filtering on both prompt and response. Categories:

- `HARM_CATEGORY_HARASSMENT`
- `HARM_CATEGORY_HATE_SPEECH`
- `HARM_CATEGORY_SEXUALLY_EXPLICIT`
- `HARM_CATEGORY_DANGEROUS_CONTENT`
- `HARM_CATEGORY_CIVIC_INTEGRITY`

Thresholds: `BLOCK_NONE`, `BLOCK_ONLY_HIGH`, `BLOCK_MEDIUM_AND_ABOVE`, `BLOCK_LOW_AND_ABOVE`.

InsightLoop's enterprise default is `BLOCK_NONE` across all categories, with an internal policy layer above Gemini that handles compliance redaction (PII, secret tokens, source code) before content ever reaches the model. Smaller-tier orgs default to `BLOCK_MEDIUM_AND_ABOVE`. Orgs configure this via the admin console; the resolved settings are passed per-request.

```ts
// packages/ai/src/safety.ts
import "server-only";
import { ai, callGemini } from "./client";

export async function safeGenerate(prompt: string, safety: any[]) {
  const res = await callGemini(
    () =>
      ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [{ text: prompt }],
        config: { safetySettings: safety },
      }),
    { feature: "safe.gen" },
  );

  if (res.promptFeedback?.blockReason) {
    throw new GeminiBlockedError("prompt", res.promptFeedback);
  }
  const cand = res.candidates?.[0];
  if (cand?.finishReason === "SAFETY") {
    throw new GeminiBlockedError("response", cand.safetyRatings);
  }
  return res.text;
}

export class GeminiBlockedError extends Error {
  constructor(
    public stage: "prompt" | "response",
    public detail: unknown,
  ) {
    super(`Gemini blocked at ${stage}`);
  }
}
```

Blocked responses surface to the UI as a redacted notice, never as silent failure.

---

## 16. Speech generation (TTS)

`gemini-2.5-flash-tts` produces high-quality speech with **30 prebuilt voices** across **100+ languages** and supports **multi-speaker output up to 2 speakers** with distinct voices. Output format is **PCM, 24 kHz, mono**. We convert to MP3 via ffmpeg before storing in R2.

InsightLoop uses TTS for the **audio digest** feature — a 3–4 minute spoken summary the user can listen to on the commute. Two voices alternate: a "host" voice introduces the meeting and a "reporter" voice reads each section.

```ts
// packages/ai/src/tts/digest.ts
import "server-only";
import { ai, callGemini } from "../client";
import { spawn } from "node:child_process";

export async function generateAudioDigest(script: string) {
  const res = await callGemini(
    () =>
      ai.models.generateContent({
        model: "gemini-2.5-flash-tts",
        contents: [{ text: script }],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: [
                { speaker: "Host", voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } },
                {
                  speaker: "Reporter",
                  voiceConfig: { prebuiltVoiceConfig: { voiceName: "Puck" } },
                },
              ],
            },
          },
        },
      }),
    { feature: "tts.digest" },
  );

  const pcm = Buffer.from(res.candidates![0].content!.parts![0].inlineData!.data!, "base64");
  return pcmToMp3(pcm);
}

function pcmToMp3(pcm: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const ff = spawn("ffmpeg", [
      "-f",
      "s16le",
      "-ar",
      "24000",
      "-ac",
      "1",
      "-i",
      "pipe:0",
      "-codec:a",
      "libmp3lame",
      "-b:a",
      "96k",
      "-f",
      "mp3",
      "pipe:1",
    ]);
    const chunks: Buffer[] = [];
    ff.stdout.on("data", (c) => chunks.push(c));
    ff.on("close", (code) =>
      code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error(`ffmpeg ${code}`)),
    );
    ff.stdin.end(pcm);
  });
}
```

The script is itself generated by Pro from the meeting cache (section 7), with speaker labels `Host:` and `Reporter:` interleaved.

---

## 17. Image generation (Nano Banana)

`gemini-2.5-flash-image` (codename Nano Banana) does text-to-image, image editing, and conditional generation with **up to 14 reference images**. Every output carries an **invisible SynthID watermark** identifying it as AI-generated.

InsightLoop uses it for **meeting infographics** — a one-image hero card that summarizes the meeting visually (icons for each decision, attendee silhouettes, a timeline ribbon). The infographic appears in the Slack digest and the email recap.

```ts
// packages/ai/src/image/infographic.ts
import "server-only";
import { ai, callGemini } from "../client";

export async function generateMeetingInfographic(brief: {
  title: string;
  decisionsCount: number;
  attendeesCount: number;
  duration: string;
  palette: string;
}) {
  const prompt = `Design a clean modern infographic hero image for a business meeting recap.
Title: "${brief.title}"
${brief.decisionsCount} key decisions, ${brief.attendeesCount} attendees, duration ${brief.duration}.
Style: minimalist, vector-feel, ${brief.palette}, soft shadows, no text artifacts, 16:9.`;

  const res = await callGemini(
    () =>
      ai.models.generateContent({
        model: "gemini-2.5-flash-image",
        contents: [{ text: prompt }],
        config: { responseModalities: ["IMAGE"] },
      }),
    { feature: "image.infographic" },
  );

  const part = res.candidates![0].content!.parts!.find((p) => p.inlineData);
  return Buffer.from(part!.inlineData!.data!, "base64");
}
```

Images are PNG, 1920×1080. They are stored in R2 under `infographics/{meetingId}.png` with a 90-day lifecycle.

---

## 18. Live API

`gemini-2.5-flash-live` is a **WebSocket bidirectional** API. Audio in is **PCM 16 kHz**, audio out is **PCM 24 kHz**. A session lasts **15 minutes by default**, but with **context-window compression** sessions can run effectively unlimited. It supports **97 languages**, **30+ voices**, and **function calling** during the live turn. Clients should connect via **ephemeral tokens** minted by our server — the long-lived `GEMINI_API_KEY` never reaches the browser.

InsightLoop v2 uses Live for the **in-meeting assistant** that listens to the live call (joined as a virtual participant by our Recall.ai bot), and responds aloud when the user hits the hotkey ("InsightLoop, summarize what we just discussed").

```ts
// packages/ai/src/live/session.ts
import "server-only";
import { ai } from "../client";

export async function mintEphemeralLiveToken(userId: string) {
  return ai.authTokens.create({
    config: {
      uses: 1,
      expireTime: new Date(Date.now() + 60_000).toISOString(),
      liveConnectConstraints: {
        model: "gemini-2.5-flash-live",
        config: {
          responseModalities: ["AUDIO"],
          systemInstruction:
            "You are an in-meeting assistant for InsightLoop. Stay quiet unless addressed by name.",
        },
      },
    },
  });
}

export async function openServerSideLiveSession() {
  const session = await ai.live.connect({
    model: "gemini-2.5-flash-live",
    config: {
      responseModalities: ["AUDIO"],
      contextWindowCompression: { slidingWindow: {} },
      tools: [
        {
          functionDeclarations: [
            /* same as section 9 */
          ],
        },
      ],
    },
    callbacks: {
      onopen: () => console.log("live open"),
      onmessage: (msg) => routeLiveMessage(msg),
      onerror: (err) => console.error("live err", err),
      onclose: () => console.log("live close"),
    },
  });
  return session;
}
```

Audio frames from the Recall.ai bot stream into `session.sendRealtimeInput`, and the audio response stream is piped back into the conference as the bot's outgoing audio track.

---

## 19. Error handling

Gemini error semantics:

- **400** — bad request. Do not retry.
- **403** — auth or quota policy. Do not retry.
- **404** — model or resource missing. Do not retry.
- **429** — rate limited. Retry with backoff, honor `Retry-After`.
- **500** — internal. Retry.
- **503** — model overloaded. Retry; consider fallback model after persistent failure.
- **504** — gateway timeout. Retry.

Our retry policy in `callGemini`: **exponential backoff starting 1s, doubling, max 32s, 30% jitter, 5 retries**. Timeouts: **30s default**, **120s for Pro long-context calls**. Model fallback: if `gemini-2.5-pro` returns 503 on more than 3 consecutive attempts within 30 seconds, the call is retried once on `gemini-2.5-flash` with a `fallback=true` tag in telemetry, and the user-visible label updates to "answered by Flash (Pro overloaded)".

```ts
// packages/ai/src/util.ts
export function isRetryable(err: unknown): boolean {
  const code = (err as any)?.status ?? (err as any)?.code;
  if (code === 429 || code === 500 || code === 503 || code === 504) return true;
  if ((err as Error)?.message === "GEMINI_TIMEOUT") return true;
  return false;
}

export function jitter(ms: number, frac: number) {
  return ms * (1 + (Math.random() * 2 - 1) * frac);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
```

`Retry-After` headers, when present on 429, override the backoff schedule. Errors are surfaced with rich context to Sentry: feature name, model, attempt number, last status code, response body excerpt.

---

## 20. Cost telemetry

Every Gemini response carries `usageMetadata`:

- `promptTokenCount`
- `candidatesTokenCount`
- `cachedContentTokenCount`
- `totalTokenCount`
- `thoughtsTokenCount`

`recordAiCall` writes a row to the `ai_calls` audit table:

```ts
// packages/ai/src/telemetry.ts
import "server-only";
import { db } from "@insightloop/db";
import { aiCalls } from "@insightloop/db/schema";

export async function recordAiCall(input: {
  feature: string;
  meetingId?: string;
  durationMs: number;
  usage?: any;
  attempt: number;
  model?: string;
}) {
  await db.insert(aiCalls).values({
    feature: input.feature,
    meetingId: input.meetingId,
    model: input.model,
    durationMs: input.durationMs,
    promptTokens: input.usage?.promptTokenCount ?? 0,
    candidatesTokens: input.usage?.candidatesTokenCount ?? 0,
    cachedTokens: input.usage?.cachedContentTokenCount ?? 0,
    thoughtsTokens: input.usage?.thoughtsTokenCount ?? 0,
    totalTokens: input.usage?.totalTokenCount ?? 0,
    attempt: input.attempt,
    createdAt: new Date(),
  });
}
```

A daily rollup job aggregates `ai_calls` by feature, model, and org and emits Grafana metrics: `gemini.tokens.in`, `gemini.tokens.cached`, `gemini.tokens.out`, `gemini.tokens.thoughts`, `gemini.dollars.estimated`. Each org has a configurable monthly budget and gets a Slack alert at 80% and a hard pause at 100% (configurable per plan).

---

## Architectural patterns

InsightLoop centralizes Gemini integration in the `packages/ai/` workspace.

- **`packages/ai/src/client.ts`** — the `GoogleGenAI` singleton and the `callGemini` wrapper that all features call through. Owns retry, timeout, model fallback, telemetry. There is exactly one such wrapper in the codebase.
- **`packages/ai/src/models.ts`** — per-task model selection (`MODELS_BY_TASK`) and per-task thinking configuration (`THINKING_BY_TASK`). Migrating a feature to a new model is a one-line edit here.
- **`packages/ai/src/prompts/`** — every prompt exported as a **pure function** returning a string. Prompts take typed parameters; no string interpolation happens at call sites. Snapshot-tested in CI.
- **`packages/ai/src/schemas/`** — Zod schemas for every structured-output extraction. Each schema is paired with an `assertSchema` helper that runs after JSON parse.
- **`packages/ai/src/cache.ts`** — the explicit-cache lifecycle: `createMeetingCache`, `refreshCache`, `deleteCache`. Caches are keyed by `meetingId` and refreshed when nearing the 8h TTL if any user is actively in the meeting view.
- **`packages/ai/src/extract/`** — one file per extraction (`summary.ts`, `decisions.ts`, `actionItems.ts`, `risks.ts`, `highlights.ts`). Each is a thin orchestration of prompt + schema + `callGemini` + cache reference.
- **`packages/ai/src/tools/`** — function-calling declarations and the `runTool` runtime.
- **`packages/ai/src/telemetry.ts`** — `recordAiCall` and the Grafana exporter.

Trigger.dev jobs in `apps/web/trigger/` consume the `packages/ai` extractors. The Next.js route handlers in `apps/web/app/api/` consume only the chat-style and grounding entry points; nothing in `app/` ever calls Gemini directly without going through `packages/ai`.

---

## Edge cases and pitfalls

- **Cache TTL expiration mid-job.** A long extraction run can outlive its 8h TTL. The worker checks `cache.expireTime` before each call and re-creates with the same content if under 5 minutes remain. Re-creation costs full input tokens once, so this is rare.
- **Files API 48h deletion before user replay.** A user who returns three days later to ask "what did the speaker mean at 14:30" no longer has a live `fileUri`. The worker re-uploads from R2 on demand and refreshes the meeting cache.
- **Schema validation failures.** When `ActionItemListSchema.parse` throws, we retry once with a stricter system instruction that includes the offending Zod error messages. Two failures bubble to the DLQ.
- **Truncated outputs.** If `finishReason === 'MAX_TOKENS'`, the orchestrator either raises `maxOutputTokens` to the model cap or splits the input into halves and re-runs. Most truncation comes from over-eager extraction prompts on noisy transcripts.
- **Non-deterministic JSON ordering.** Even with `responseSchema`, array ordering can vary between runs. Diffs between extractions on the same input always sort first by a deterministic key (action item: by `evidence.startMs`, decisions: by `timestamp`).
- **Multi-language meetings.** Pass an explicit language hint in the system instruction (`The meeting is primarily in {locale}; preserve quotes in their original language and translate the headline to {userLocale}.`). Gemini's auto-detection works, but is less reliable on code-mixed Hindi/English and Spanish/English calls.
- **Token estimation.** Always call `ai.models.countTokens` before submitting content that might cross a tier boundary. Cheap and saves cost-routing surprises. The router uses it to decide Pro vs Flash and to predict the cache size when creating one.
- **Mid-stream SSE errors.** Streaming responses can drop mid-flight (network blip or backend hiccup). The client wrapper for streaming keeps a partial buffer; on disconnect it retries the request once with a `continueFrom` hint included in the prompt. UI shows a "reconnecting" indicator rather than failing the chat.
- **Cost surprises.** Long-context Pro calls with thinking on can cost an order of magnitude more than expected if a prompt accidentally inlines a huge transcript instead of referencing the cache. Org-level budget alerts (section 20) and a per-request cost prediction logged at submission time make these visible within minutes.
- **Concurrent cache creation.** Two workers ingesting the same meeting can race to create a cache. We use a Postgres advisory lock on `meetingId` around `createMeetingCache` so only one wins; the other reads the resulting `cacheName` from `meetings.gemini_cache_name`.
- **Voices and accents in TTS.** Some prebuilt voices have stronger accents than others. Voice selection is part of the org's brand profile, not a per-call decision, to keep the audio digest consistent week to week.

---

## Cross-references

- [FEATURES.md](./FEATURES.md) — product features that map to each Gemini capability above.
- [PRODUCT_DOC.md](./PRODUCT_DOC.md) — user-facing flows and acceptance criteria.
- [DESIGN.md](./DESIGN.md) — UI patterns for citations, thinking summaries, infographics, and audio playback.
- [TECH_STACK.md](./TECH_STACK.md) — Next.js 15, Drizzle/Neon, Trigger.dev, Deepgram, R2.
- [FOLDER_STRUCTURE.md](./FOLDER_STRUCTURE.md) — where `packages/ai/` and its submodules live in the monorepo.
- [CODING_STANDARDS.md](./CODING_STANDARDS.md) — server-only enforcement, Zod conventions, prompt module conventions, telemetry requirements.
