# InsightLoop - System Design

> Engineering blueprint for the InsightLoop AI meeting intelligence platform. This document is the single source of truth for the system's architecture, data model, processing pipeline, and operational posture. Read this before writing or changing code in any service.

---

## 1. Goals and Non-Goals

### 1.1 Goals

| #   | Goal                                                                                                                         | Definition of done                                                                                                                  |
| --- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| G1  | Convert any meeting recording (video / audio / pre-existing transcript / live stream) into structured organizational memory. | A 60-minute meeting produces a transcript, three summary flavors, action items, decisions, topics, and embeddings in <= 10 min p95. |
| G2  | Provide a searchable, citable AI chatbot over the entire meeting history of a tenant.                                        | Hybrid search returns top-5 chunks in <= 800 ms p95; first chat token in <= 2 s p95.                                                |
| G3  | Detect _change across meetings_ (new decisions, reversed decisions, repeated blockers, dropped ideas).                       | Change records are produced for every meeting that follows another meeting sharing >= 1 topic.                                      |
| G4  | Be safe to operate as multi-tenant SaaS for regulated mid-market customers.                                                  | Postgres Row-Level Security on every table; SAML/SCIM via WorkOS; SOC 2 friendly audit log.                                         |
| G5  | Be cheap and fast enough to ship.                                                                                            | Median cost per meeting hour <= $0.45 of inference; p95 processing <= 10 min.                                                       |
| G6  | Be model-agnostic at the boundary, Gemini-first inside.                                                                      | A `geminiClient` wrapper with fallback policy; no Gemini API types leak above the wrapper.                                          |

### 1.2 Non-Goals (v1)

- **Real-time live coaching during a meeting.** The Gemini 2.5 Flash Live integration is scaffolded but disabled in v1.
- **Native mobile apps.** Mobile is responsive web only. Native is a v2 conversation.
- **On-prem / air-gapped deployment.** We are SaaS-only. Customer-managed encryption keys (CMEK) is a v2 conversation.
- **Custom fine-tuned models.** We rely on prompt engineering, structured output, and context caching. No SFT, no LoRA, no DPO.
- **Project management features.** Action items sync _out_ to Jira / Linear / Asana, but we are not a kanban replacement.
- **Video editing.** We index and timestamp; we do not render new video.

---

## 2. High-Level Architecture

```mermaid
flowchart LR
    subgraph Client
        B[Browser - Next.js RSC]
    end

    subgraph Edge[Vercel Edge]
        E[Edge Middleware: auth, rate-limit, tenant header]
    end

    subgraph App[Next.js App Router on Vercel]
        RSC[React Server Components]
        SA[Server Actions]
        RH[Route Handlers /api/v1/*]
        WS[SSE / streamText handlers]
    end

    subgraph Jobs[Trigger.dev Workers]
        ORCH[Job Orchestrator]
        STT[STT Adapter]
        EMB[Embedding Worker]
        EXT[Insight Extractor]
        CHG[Change Detector]
        NOTIF[Notification Dispatcher]
    end

    subgraph AI[External AI]
        DG[Deepgram Nova-3]
        AAI[AssemblyAI Universal-2]
        GEM[Gemini 2.5 family]
    end

    subgraph Data[Stateful services]
        PG[(Neon Postgres + pgvector)]
        R2[(Cloudflare R2)]
        REDIS[(Upstash Redis - rate limit / cache)]
    end

    subgraph Identity
        CLERK[Clerk]
        WORKOS[WorkOS]
    end

    B -->|HTTPS| E
    E --> RSC
    E --> RH
    E --> WS
    RSC -->|Drizzle| PG
    SA -->|Drizzle| PG
    SA -->|trigger| ORCH
    RH -->|stream| WS
    WS --> GEM
    ORCH --> STT
    ORCH --> EMB
    ORCH --> EXT
    ORCH --> CHG
    ORCH --> NOTIF
    STT --> DG
    STT --> AAI
    EXT --> GEM
    EMB --> GEM
    CHG --> GEM
    ORCH --> PG
    ORCH --> R2
    EMB --> PG
    B -.->|signed PUT| R2
    E --> CLERK
    CLERK --> WORKOS
    NOTIF --> REDIS
```

The data plane is split cleanly: synchronous reads/writes go through Next.js (RSC + Server Actions + Route Handlers); anything that takes longer than ~5 seconds runs on Trigger.dev. The browser uploads directly to R2 using a presigned PUT to keep Vercel function memory and time within free-tier-shaped limits.

---

## 3. Component Architecture

### 3.1 Web App (Next.js 15 App Router)

- **Responsibility.** Server-rendered UI, routing, RSC-first data fetching from Neon, light client interactivity (player, chat box, drag-drop kanban).
- **Inputs.** HTTPS requests, Clerk session cookie, query/path params, form data.
- **Outputs.** HTML (RSC), JSON for client components, redirects.
- **Key deps.** Drizzle ORM, Clerk SDK, AI SDK (`useChat`), Tailwind, shadcn/ui, Radix.
- **Scaling notes.** Stateless. Horizontally scales as Vercel Serverless Functions. RSC payload sizes capped at ~1 MB by paginating transcript segments and lazy-loading large objects.

### 3.2 Server Actions Layer (`src/server/actions/*`)

- **Responsibility.** Tenant-aware mutating operations: create meeting, retry pipeline step, update action item, accept change suggestion, invite member.
- **Inputs.** `FormData` or typed args (validated by Zod), tenant context from `auth()`.
- **Outputs.** Mutation result; `revalidatePath` / `revalidateTag` calls.
- **Key deps.** Zod, Drizzle, `tenantGuard()`, Trigger.dev `trigger()` client.
- **Scaling notes.** Idempotent: every mutation either takes an explicit `clientMutationId` or is naturally idempotent (set state, not increment). Origin header is enforced; only same-origin POSTs accepted.

### 3.3 API Route Handlers (`src/app/api/v1/*`)

- **Responsibility.** External REST API and SSE streaming chat. See Section 8 for the surface.
- **Inputs.** HTTPS, Bearer token (org API key) or Clerk session.
- **Outputs.** JSON, `text/event-stream` for chat.
- **Key deps.** `geminiClient`, Drizzle, rate limiter, problem-details serializer.
- **Scaling notes.** Streaming routes pinned to Node runtime (not Edge) because of the Trigger.dev client and Postgres pooler. Idle CPU on Vercel is fine; the bottleneck is upstream Gemini latency.

### 3.4 Trigger.dev Job Orchestrator (`src/jobs/*`)

- **Responsibility.** Owns the long-running post-upload pipeline. Each step is its own Trigger.dev task so they can retry independently and emit structured logs.
- **Inputs.** Job payload `{ meetingId, orgId, stepHint? }`.
- **Outputs.** Side effects in Postgres + R2; emits `JobRun` rows for observability.
- **Key deps.** Trigger.dev SDK v3, `geminiClient`, STT adapter, Drizzle.
- **Scaling notes.** Concurrency capped per-org (default 4) to prevent a single tenant from saturating the Gemini quota. Backpressure via Trigger.dev queues.

### 3.5 STT Adapter

- **Responsibility.** Hide the difference between Deepgram and AssemblyAI behind one interface.
- **Inputs.** Signed R2 URL, language hint, diarization flag.
- **Outputs.** A normalized transcript object (segments with speakers, ms-precision timestamps, confidence, words).
- **Key deps.** `@deepgram/sdk`, `assemblyai`, an internal `TranscriptDTO` type.
- **Scaling notes.** Both providers are async (callback/poll). We always use webhooks for completion to avoid wasting worker time polling.

```ts
// src/server/stt/types.ts
export interface SttProvider {
  readonly name: "deepgram" | "assemblyai";
  start(input: {
    audioUri: string;
    languageHint?: string;
    diarize: boolean;
  }): Promise<{ jobId: string }>;
  fetch(jobId: string): Promise<TranscriptDTO>;
}
```

### 3.6 Gemini Client Wrapper

See Section 6 for full design. Centralized retry, timeout, fallback, structured output via Zod, context caching, cost telemetry.

### 3.7 Embedding Worker

- **Responsibility.** Chunk transcripts on speaker-turn boundaries, embed with `gemini-embedding-001` at 1536d (Matryoshka truncated), write to `embeddings` table.
- **Inputs.** `meetingId`.
- **Outputs.** Vector rows + back-references to `transcript_segments.embedding_id`.
- **Key deps.** `geminiClient.embed.batch()` via Gemini Batch API.
- **Scaling notes.** Batched in groups of 100 to amortize HTTP overhead; Batch API is ~50% cheaper than synchronous embeds. We accept 24h latency budget for re-embeds on schema migrations.

### 3.8 RAG Retrieval Service (`src/server/rag/*`)

- **Responsibility.** Hybrid BM25 + vector retrieval, RRF fusion, optional cross-encoder rerank, metadata filtering, citation hydration.
- **Inputs.** Query text, tenant context, filters (date range, meetings, participants, topics).
- **Outputs.** Ordered list of chunks with `{ chunkId, meetingId, startMs, text, score }`.
- **Scaling notes.** BM25 via Postgres `tsvector` (GIN index); vector via `pgvector` HNSW. Both indexes are partial on `org_id` for cache locality.

### 3.9 Change Detection Engine

- **Responsibility.** For every new meeting, compute a structured diff against the last _k_ meetings sharing >= 1 topic. Three layers: (1) structured equality on decisions/action-items, (2) embedding cosine on summary, (3) LLM-as-judge with `gemini-2.5-flash-lite` for borderline cases.
- **Inputs.** New meeting id, candidate prior meeting ids.
- **Outputs.** Rows in `changes` table.
- **Scaling notes.** Bounded fan-out: maximum 10 prior meetings considered per new meeting; sorted by recency \* topic-overlap.

### 3.10 Notification Dispatcher

- **Responsibility.** Fan out events (`meeting.ready`, `change.detected`, `action_item.assigned`) to webhooks, email, Slack.
- **Inputs.** `event` row from outbox.
- **Outputs.** Delivery rows + retry state.
- **Scaling notes.** Outbox pattern; exponential backoff: 30s -> 5min -> 30min -> 2h -> 12h, then DLQ.

### 3.11 Storage Gateway (R2)

- **Responsibility.** Sign uploads/downloads, enforce per-tenant bucket prefixes, handle multipart for >100 MB files.
- **Inputs.** `{ orgId, kind, contentType, size }`.
- **Outputs.** Presigned URL valid for 15 min.
- **Scaling notes.** All paths start with `orgs/{orgId}/...` so an accidental misconfiguration is at least scoped to a tenant. Server-side encryption defaults are on.

### 3.12 Auth and Tenant Guard

- **Responsibility.** Resolve `{ userId, orgId, role }` from Clerk; enforce it in every server-side entry point.
- **Inputs.** Request.
- **Outputs.** `Ctx` object injected into Server Actions and Route Handlers.
- **Scaling notes.** `tenantGuard()` is a single helper. RLS in Postgres is the second line of defense (Section 11).

---

## 4. Data Model

### 4.1 Entity-Relationship Overview

```mermaid
erDiagram
    orgs ||--o{ memberships : has
    users ||--o{ memberships : in
    orgs ||--o{ api_keys : owns
    orgs ||--o{ audit_log : writes
    orgs ||--o{ meetings : owns
    meetings ||--|| transcripts : has
    meetings ||--o{ transcript_segments : contains
    meetings ||--o{ speakers : has
    meetings ||--o{ summaries : has
    meetings ||--o{ highlights : has
    meetings ||--o{ action_items : has
    meetings ||--o{ decisions : has
    meetings ||--o{ meeting_topics : tagged
    topics ||--o{ meeting_topics : on
    topics ||--o{ topics : parent_of
    orgs ||--o{ changes : tracks
    transcript_segments ||--o{ embeddings : embeds
    summaries ||--o{ embeddings : embeds
    decisions ||--o{ embeddings : embeds
    orgs ||--o{ conversations : owns
    conversations ||--o{ chat_messages : has
    meetings ||--o{ jobs : runs
    orgs ||--o{ webhooks : registers
    webhooks ||--o{ webhook_deliveries : delivers
```

### 4.2 Reference Drizzle Schemas

These are reference shapes - not exhaustive; see `src/server/db/schema/*` for the canonical version.

```ts
// src/server/db/schema/core.ts
import {
  pgTable,
  text,
  uuid,
  timestamp,
  integer,
  jsonb,
  pgEnum,
  real,
  index,
} from "drizzle-orm/pg-core";
import { vector } from "pgvector/drizzle-orm";

export const role = pgEnum("role", ["owner", "admin", "member", "viewer"]);
export const meetingStatus = pgEnum("meeting_status", [
  "uploading",
  "queued",
  "transcribing",
  "embedding",
  "extracting",
  "detecting",
  "ready",
  "failed",
]);
export const sourceType = pgEnum("source_type", ["video", "audio", "transcript", "live"]);
export const changeKind = pgEnum("change_kind", [
  "new_decision",
  "modified_decision",
  "reversed_decision",
  "removed_idea",
  "resolved_blocker",
  "repeated_issue",
]);

export const orgs = pgTable("orgs", {
  id: uuid("id").primaryKey().defaultRandom(),
  clerkOrgId: text("clerk_org_id").notNull().unique(),
  name: text("name").notNull(),
  plan: text("plan").notNull().default("starter"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const meetings = pgTable(
  "meetings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id),
    title: text("title").notNull(),
    sourceType: sourceType("source_type").notNull(),
    sourceUri: text("source_uri").notNull(),
    durationSeconds: integer("duration_seconds"),
    recordedAt: timestamp("recorded_at", { withTimezone: true }),
    language: text("language").default("en"),
    status: meetingStatus("status").notNull().default("uploading"),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    orgIdx: index("meetings_org_idx").on(t.orgId, t.recordedAt),
    statusIdx: index("meetings_status_partial")
      .on(t.orgId, t.status)
      .where(/* sql */ `status in ('queued','transcribing','embedding','extracting','detecting')`),
  }),
);

export const transcriptSegments = pgTable(
  "transcript_segments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    speakerId: uuid("speaker_id"),
    startMs: integer("start_ms").notNull(),
    endMs: integer("end_ms").notNull(),
    text: text("text").notNull(),
    confidence: real("confidence"),
    embeddingId: uuid("embedding_id"),
  },
  (t) => ({
    meetingIdx: index("seg_meeting_idx").on(t.meetingId, t.startMs),
    ftsIdx: index("seg_fts_idx").using("gin", /* sql */ `to_tsvector('english', text)`),
  }),
);

export const embeddings = pgTable(
  "embeddings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id),
    objectType: text("object_type").notNull(), // 'segment' | 'summary' | 'decision' | 'action_item'
    objectId: uuid("object_id").notNull(),
    vec: vector("vec", { dimensions: 1536 }).notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => ({
    hnsw: index("embeddings_hnsw_idx").using("hnsw", t.vec.op("vector_cosine_ops")),
    orgIdx: index("embeddings_org_idx").on(t.orgId, t.objectType),
  }),
);
```

### 4.3 Index Strategy

| Table                 | Index                                                      | Type                            | Purpose          |
| --------------------- | ---------------------------------------------------------- | ------------------------------- | ---------------- |
| `meetings`            | `(org_id, recorded_at desc)`                               | b-tree                          | Inbox feed       |
| `meetings`            | `(org_id, status)` partial where status in (active states) | b-tree partial                  | Job scanning     |
| `transcript_segments` | `(meeting_id, start_ms)`                                   | b-tree                          | Player scrubbing |
| `transcript_segments` | `to_tsvector(text)`                                        | GIN                             | BM25             |
| `embeddings`          | `vec`                                                      | HNSW (m=16, ef_construction=64) | ANN              |
| `action_items`        | `(org_id, status, due_date)`                               | b-tree                          | Board view       |
| `changes`             | `(org_id, detected_at desc)`                               | b-tree                          | Timeline         |
| `audit_log`           | `(org_id, at desc)`                                        | b-tree                          | Forensics        |

We start with HNSW on pgvector. The migration trigger to Turbopuffer / Pinecone (Section 15) is "vector table > 50M rows OR p95 ANN latency > 250 ms".

### 4.4 RLS Policy Sketch

Every tenant-scoped table has an `org_id` column and the following policy. The application sets `app.org_id` as a session GUC after `tenantGuard()` resolves the request.

```sql
alter table meetings enable row level security;

create policy tenant_isolation on meetings
  using (org_id = current_setting('app.org_id', true)::uuid)
  with check (org_id = current_setting('app.org_id', true)::uuid);

-- Repeated for every tenant-scoped table; a Drizzle migration helper
-- emits these policies automatically from a `withTenancy()` table wrapper.
```

Connections from Trigger.dev workers use a separate role (`worker_app`) which has `BYPASSRLS = false` and re-asserts `app.org_id` per job.

---

## 5. Processing Pipeline

The pipeline is a Trigger.dev DAG. Each step is a separate task; the orchestrator transitions `meetings.status` between them. Idempotency keys for every step are derived as `sha256(meetingId + step + inputVersion)`.

```mermaid
sequenceDiagram
    participant B as Browser
    participant W as Web (SA)
    participant R2 as R2
    participant T as Trigger.dev
    participant DG as Deepgram
    participant G as Gemini
    participant DB as Postgres

    B->>W: createMeeting()
    W->>R2: presign PUT
    W-->>B: { uploadUrl, meetingId }
    B->>R2: PUT video.mp4
    B->>W: finalizeUpload(meetingId)
    W->>T: trigger pipeline.run
    T->>DG: submit transcribe job (webhook callback)
    DG-->>T: webhook { jobId, transcript }
    T->>DB: insert segments + speakers
    T->>G: batch embed segments (BatchAPI)
    G-->>T: embeddings
    T->>DB: upsert embeddings (HNSW)
    T->>G: extract insights (Pro, thinking, cached transcript)
    G-->>T: structured JSON
    T->>DB: write summaries, action_items, decisions, topics
    T->>G: change detection (Flash-Lite as judge)
    G-->>T: change verdicts
    T->>DB: insert changes
    T->>DB: meetings.status = 'ready'
    T->>B: SSE meeting.ready
```

### 5.1 Step Specs

| #   | Step                | Input                 | Output                                                 | Model / config                                                                                                                                                           | Idempotency key          | Retry policy                                                             | p95 latency                 | Failure handling                                         | OTEL events                                          |
| --- | ------------------- | --------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ | ------------------------------------------------------------------------ | --------------------------- | -------------------------------------------------------- | ---------------------------------------------------- |
| 1   | Upload finalize     | `meetingId`           | `pipeline.run` job                                     | n/a                                                                                                                                                                      | `finalize:{meetingId}`   | n/a                                                                      | <50 ms                      | Mark failed, surface to user                             | `meeting.finalized`                                  |
| 2   | Transcribe          | `audioUri`            | normalized transcript                                  | Deepgram Nova-3 (en, smart_format, diarize=true). Fallback: AssemblyAI Universal-2 on 5xx or low-confidence (mean conf < 0.78)                                           | `stt:{meetingId}:v1`     | exp backoff 2s start, 2x, max 60s, 5 retries; then provider fallback     | 0.3x meeting length         | Switch provider; if both fail, status=failed             | `stt.started`, `stt.completed`, `stt.fallback`       |
| 3   | Diarization stitch  | raw segments          | speaker-stitched segments                              | rules engine; merge same-speaker turns < 1.5s apart                                                                                                                      | `diar:{meetingId}:v1`    | 3 retries, fixed 500 ms                                                  | <5 s                        | Skip stitching, keep raw                                 | `diar.completed`                                     |
| 4   | Speaker stats       | segments              | `speakers` rows                                        | n/a                                                                                                                                                                      | `stats:{meetingId}:v1`   | 3 retries                                                                | <2 s                        | Best-effort                                              | `speakers.computed`                                  |
| 5   | Chunk + embed       | segments              | embedding rows                                         | `gemini-embedding-001`, `task_type=RETRIEVAL_DOCUMENT`, 1536d Matryoshka, **Gemini Batch API**                                                                           | `emb:{meetingId}:v1`     | exp backoff 1s start, 2x, max 32s, 5 retries on 429/5xx                  | 1-3 min per hour of meeting | Re-enqueue at lower batch size on partial fail           | `embed.batch.submitted`, `embed.batch.done`          |
| 6   | Index               | embeddings            | HNSW rows committed                                    | n/a                                                                                                                                                                      | `idx:{meetingId}:v1`     | 3 retries                                                                | <10 s                       | Re-enqueue                                               | `index.committed`                                    |
| 7   | Insight extract     | transcript            | summaries, highlights, action_items, decisions, topics | `gemini-2.5-pro`, `thinking={budget: 8192}`, structured output via Zod->JSON schema, **explicit context cache** of transcript, TTL 8h, reused across N extraction passes | `insight:{meetingId}:v2` | 3 retries on 5xx/429, jitter 30%, fall back to `gemini-2.5-flash` on 503 | 1-2 min                     | Partial-write: each insight kind committed independently | `insight.extracted`, `insight.fallback`, `cache.hit` |
| 8   | Change detect       | new + last k meetings | `changes` rows                                         | embedding cosine threshold 0.82; `gemini-2.5-flash-lite` for borderline 0.70-0.82; thinking off                                                                          | `chg:{meetingId}:v1`     | 3 retries                                                                | <30 s                       | Skip on persistent failure                               | `change.detected`, `change.skipped`                  |
| 9   | Infographic (opt)   | summary               | PNG to R2                                              | `gemini-2.5-flash-image`                                                                                                                                                 | `info:{meetingId}:v1`    | 2 retries                                                                | <20 s                       | Skip silently                                            | `image.rendered`                                     |
| 10  | Audio summary (opt) | summary               | MP3 to R2                                              | `gemini-2.5-flash-tts`                                                                                                                                                   | `tts:{meetingId}:v1`     | 2 retries                                                                | <20 s                       | Skip silently                                            | `tts.rendered`                                       |
| 11  | Notify              | meeting               | webhook deliveries                                     | n/a                                                                                                                                                                      | `notif:{meetingId}:v1`   | exponential 30s/5m/30m/2h/12h then DLQ                                   | <5 s per delivery           | Outbox row stays until acked                             | `webhook.delivered`                                  |
| 12  | Mark ready          | meeting               | `status='ready'`                                       | n/a                                                                                                                                                                      | `ready:{meetingId}:v1`   | n/a                                                                      | <100 ms                     | n/a                                                      | `meeting.ready`                                      |

Steps 5 and 7 share the transcript as an **explicit Gemini context cache** so that the cost of tokens-in is paid once per meeting even though four extraction passes (summary, action items, decisions, topics) reference it. Cache TTL is 8 hours; we extend on hit.

---

## 6. AI Architecture

### 6.1 The `geminiClient`

A single wrapper is the only place in the codebase that imports `@google/genai`. All other code talks to this wrapper.

```ts
// src/server/ai/gemini.ts
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

const RETRYABLE = new Set([429, 500, 503, 504]);
const FALLBACK: Record<string, string> = {
  "gemini-2.5-pro": "gemini-2.5-flash", // on 503
};

export interface GenerateOpts<T> {
  model: "gemini-2.5-pro" | "gemini-2.5-flash" | "gemini-2.5-flash-lite";
  prompt: string;
  schema?: z.ZodType<T>;
  thinkingBudget?: number; // 0 disables; default per-task
  cacheId?: string; // explicit context-cache reference
  timeoutMs?: number; // default 60_000
  feature: string; // for cost telemetry
}

export async function generate<T>(opts: GenerateOpts<T>): Promise<{ data: T; usage: Usage }> {
  let attempt = 0;
  let model = opts.model;
  let delay = 1000;
  while (true) {
    try {
      return await withTimeout(callOnce<T>({ ...opts, model }), opts.timeoutMs ?? 60_000);
    } catch (err) {
      const code = httpCode(err);
      const fatal = code !== undefined && !RETRYABLE.has(code);
      if (fatal || attempt >= 5) throw err;
      if (code === 503 && FALLBACK[model]) model = FALLBACK[model] as typeof model;
      const jitter = delay * 0.3 * Math.random();
      await sleep(delay + jitter);
      delay = Math.min(delay * 2, 32_000);
      attempt += 1;
    }
  }
}
```

Concrete numbers:

- **Retry:** exponential 1s start, 2x growth, cap 32s, 30% jitter, max 5 retries, only on 429/500/503/504.
- **Per-call timeout:** 60s default, 180s for `gemini-2.5-pro` with thinking on.
- **Model fallback:** Pro -> Flash on 503 only (preserves structured-output guarantees).
- **Context cache:** explicit, TTL 8h, extended on hit; one cache per `meetingId`; key format `mtg:{meetingId}:v{schemaVersion}`.
- **Structured output:** every call that returns data goes through a Zod schema; we generate the Gemini JSON schema from Zod via `zod-to-json-schema`.
- **Thinking budgets:** Pro extract = 8192; Flash chat = 2048; Flash-Lite classify = 0.
- **Safety settings:** configurable per-org via `orgs.ai_safety jsonb`. Defaults: `HARM_CATEGORY_HARASSMENT=BLOCK_MEDIUM_AND_ABOVE`, etc.
- **Cost telemetry:** every call writes a row `{ feature, model, tokensIn, tokensOut, cachedTokens, latencyMs, orgId }` to a `llm_calls` ring buffer; aggregated nightly into Langfuse.

### 6.2 Per-Feature Model Choice

| Feature                           | Model                        | Why                                            |
| --------------------------------- | ---------------------------- | ---------------------------------------------- |
| Canonical extraction              | `gemini-2.5-pro` + thinking  | Highest fidelity, runs once per meeting        |
| Chat RAG synthesis                | `gemini-2.5-flash`           | Sub-2s first token; uses Pro-extracted context |
| Owner / topic classification      | `gemini-2.5-flash-lite`      | Cheap, structured                              |
| Change "is it the same decision?" | `gemini-2.5-flash-lite`      | Fast judge with low budget                     |
| Live assistant (v2)               | `gemini-2.5-flash-live`      | Realtime                                       |
| Infographics                      | `gemini-2.5-flash-image`     | Image-out                                      |
| Audio summary                     | `gemini-2.5-flash-tts`       | TTS                                            |
| Embedding                         | `gemini-embedding-001` 1536d | Matryoshka; pgvector friendly                  |

---

## 7. RAG Design

### 7.1 Chunking

We chunk on **speaker-turn boundaries** with one-turn overlap. Empirically (a) speakers preserve semantic intent, (b) one-turn overlap recovers cross-turn questions like "what did Maya respond?". Hard cap: 1200 tokens per chunk; if a single turn exceeds it, split on sentence boundary.

### 7.2 Hybrid Retrieval

```mermaid
flowchart LR
    Q[Query] --> R[Rewriter Flash-Lite]
    R --> BM[BM25 - tsvector]
    R --> VEC[pgvector cosine]
    BM --> RRF[Reciprocal Rank Fusion k=60]
    VEC --> RRF
    RRF --> TOP50[Top 50]
    TOP50 --> RR[Cross-encoder rerank: Cohere 3.5 or Voyage rerank-2]
    RR --> TOP5[Top 5]
    TOP5 --> SYN[Flash synthesizer]
    SYN --> ANS[Answer + citations]
```

- **BM25:** `to_tsvector('english', text)` with GIN; query via `plainto_tsquery`. `ts_rank_cd`-weighted by `(meeting_recency, speaker_importance)`.
- **Vector:** pgvector HNSW (m=16, ef_construction=64, ef_search=80 at query time). Cosine.
- **RRF:** `score = sum(1/(k + rank))` with `k=60`. We blend exactly two lists.
- **Rerank:** optional, on by default for plans `pro`+. We use Cohere Rerank 3.5 (multilingual) with Voyage rerank-2 as failover.
- **Filters:** `org_id` (mandatory), `meeting_id in (...)`, `recorded_at between`, `speaker_id in (...)`, `topic_id in (...)`. Applied as `WHERE` clauses _before_ ANN so we keep recall high.
- **Citations:** every returned chunk has `{ meetingId, startMs, endMs, segmentId }`. The UI renders these as `meeting/{id}?t=12345` deep links.

---

## 8. API Design

### 8.1 Conventions

- **Versioning:** URL-based `/api/v1/`. Breaking changes bump to `/api/v2/`. Non-breaking additions go in v1.
- **Auth:** `Authorization: Bearer ilk_live_...` for API keys; Clerk session cookies for first-party UI.
- **Tenancy:** API key is org-scoped. We never need `org_id` in the URL.
- **Idempotency:** `Idempotency-Key` header on all `POST`/`PUT`; we hash payload + key and dedupe for 24h.
- **Pagination:** cursor-based. `?cursor=opaque&limit=50`. Response carries `nextCursor` (nullable). Max limit 200.
- **Errors:** RFC 7807 problem-details JSON.

```json
{
  "type": "https://insightloop.dev/errors/quota-exceeded",
  "title": "Quota exceeded",
  "status": 429,
  "detail": "Org has exceeded 500 chat messages/day on the starter plan",
  "instance": "/api/v1/chat/messages",
  "code": "QUOTA_EXCEEDED",
  "retryAfter": 3600
}
```

- **Rate limits (per org):** Starter 60 rpm / 10 rps; Pro 600 rpm / 50 rps; Enterprise negotiated. Enforced via Upstash Redis sliding window. `429` includes `Retry-After`.

### 8.2 Endpoints

| Method | Path                                | Purpose                                   | Notes                                                                 |
| ------ | ----------------------------------- | ----------------------------------------- | --------------------------------------------------------------------- |
| POST   | `/api/v1/meetings`                  | Create + return presigned upload          | Body `{ title, sourceType, language? }`.                              |
| GET    | `/api/v1/meetings/:id`              | Full meeting                              | Includes summaries (lazy: query param `?expand=summaries,decisions`). |
| GET    | `/api/v1/meetings/:id/segments`     | Paginated segments                        | `?cursor=&limit=`                                                     |
| GET    | `/api/v1/meetings/:id/action-items` | List                                      | Filterable by `status`, `owner`.                                      |
| GET    | `/api/v1/meetings/:id/decisions`    | List                                      |                                                                       |
| GET    | `/api/v1/meetings/:id/changes`      | Changes detected referencing this meeting |                                                                       |
| GET    | `/api/v1/search`                    | Hybrid search                             | `?q=&filters=...`; returns chunks + citations.                        |
| POST   | `/api/v1/chat/messages`             | Streaming chat                            | `text/event-stream`; tokens + citation deltas + done.                 |
| POST   | `/api/v1/webhooks`                  | Register webhook                          | Body `{ url, events[], secret? }`.                                    |
| POST   | `/api/v1/integrations/jira/sync`    | Sync action items to Jira                 | Tool callback used by chat agent.                                     |

### 8.3 Server Actions (Internal)

Internal mutating logic lives in Server Actions, not REST. They are POST-only (Next.js enforces), origin-checked, and accept Zod-validated payloads.

```ts
"use server";
export async function createMeeting(input: CreateMeetingInput) {
  const ctx = await tenantGuard();
  const parsed = createMeetingSchema.parse(input);
  const meeting = await db.transaction(async (tx) => insertMeeting(tx, ctx, parsed));
  await triggerPipeline.enqueue({ meetingId: meeting.id, orgId: ctx.orgId });
  revalidateTag(`org:${ctx.orgId}:meetings`);
  return meeting;
}
```

---

## 9. Frontend Design

### 9.1 Route Structure

```
app/
  (marketing)/
    page.tsx
    pricing/page.tsx
  (auth)/
    sign-in/[[...rest]]/page.tsx
    sign-up/[[...rest]]/page.tsx
  (app)/
    layout.tsx                            // OrgSwitcher + Sidebar
    orgs/[orgId]/
      inbox/page.tsx                      // Recent meetings
      meetings/[meetingId]/
        page.tsx                          // Detail (transcript + summary tabs)
        action-items/page.tsx
        decisions/page.tsx
        chat/page.tsx
      action-items/page.tsx               // Kanban across all meetings
      decisions/page.tsx                  // Decisions log
      changes/page.tsx                    // Changes timeline
      search/page.tsx
      settings/
        members/page.tsx
        integrations/page.tsx
        billing/page.tsx
  api/v1/...                              // REST
```

### 9.2 Key Views

- **Inbox.** RSC. Shows recent meetings + processing status (live via SSE).
- **Meeting Detail.** Two-pane: video/audio player on the left, tabs on the right (Summary / Transcript / Action Items / Decisions / Highlights / Chat). Clicking a transcript segment or summary citation seeks the player.
- **Action Items Board.** Kanban (Backlog / In Progress / Done). Drag-drop with optimistic mutation; server reconciles.
- **Decisions Log.** Filterable by topic, date, owner; each row expands to evidence segments.
- **Changes Timeline.** Vertical timeline; each entry is a diff card with before/after snapshots.
- **Chat.** Persistent left rail of conversations; main pane is `useChat` from AI SDK; citations rendered inline.
- **Search.** Query box + filter chips (date, participants, topics); results are chunk cards.
- **Settings.** Members (Clerk-backed UI), Integrations, Billing.

### 9.3 State Management

- **Default:** React Server Components + Server Actions. No client state unless interactive.
- **Client state (Zustand):** chat session (current conversation id, draft message, pending tool calls), media player sync (current time, playing meeting id).
- **Cache:** `revalidateTag` for cross-route invalidations (e.g. `org:{id}:meetings`).

### 9.4 Streaming UI Patterns

- AI SDK's `useChat` against `/api/v1/chat/messages`.
- Route handler uses `streamText` from AI SDK with the `geminiClient` model adapter; emits text deltas and structured `data` parts for citations.
- Insight extraction streams partial JSON to the meeting detail page using the AI SDK's structured-streaming primitive; the UI shows summaries appearing field by field.

### 9.5 Accessibility & Theming

- WCAG 2.2 AA; tested with axe-core in CI.
- Full keyboard nav: `j/k` between segments, `space` play/pause, `c` open chat.
- ARIA: transcript player exposes a `region` with `aria-live="polite"` for caption updates.
- Captions on the video element are sourced from segments.
- Tailwind tokens (`bg-surface`, `text-on-surface`, etc.). Light/dark themes via `data-theme` on `<html>`.

---

## 10. UX Patterns

| Pattern                | Detail                                                                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Player-transcript sync | Active segment is highlighted; click jumps. Two-way: scrubbing video scrolls the transcript into view.                        |
| Citations everywhere   | Every fact in a summary, decision card, or chat message is wrapped in a `<Cite meetingId startMs>` component. Click = jump.   |
| Confidence indicators  | Action items with `confidence < 0.7` get an amber dot and a "Review" CTA; below 0.5 they go in a separate "Suggested" bucket. |
| Diff view              | Decisions changed across meetings render a side-by-side with red strikethrough / green insertion.                             |
| Skeleton + live status | While processing, the detail page shows skeleton cards plus a live status pill ("Transcribing... 47%") fed by SSE.            |
| Empty states           | Each list view has a tailored empty state (e.g. "No decisions yet - try uploading your first meeting").                       |
| Optimistic mutations   | Action item status changes apply instantly; rollback on error with a toast.                                                   |

---

## 11. Security

| Concern                | Control                                                                                                                                                                |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tenant isolation       | `tenantGuard()` on every server entry point; Postgres RLS as DiD; signed R2 paths prefixed with `orgs/{orgId}/`.                                                       |
| AuthN                  | Clerk first-party; WorkOS for SAML/SCIM enterprise. Session JWT verified at edge.                                                                                      |
| AuthZ                  | Roles `owner > admin > member > viewer`. Decisions encoded in a `can(ctx, action, resource)` helper.                                                                   |
| Transport              | TLS 1.3 everywhere. HSTS preload.                                                                                                                                      |
| At rest                | R2 SSE; Neon at-rest encryption; backups encrypted.                                                                                                                    |
| Secrets                | Vercel env vars; GitHub Actions OIDC for CI; no secrets in repo. Secret rotation playbook in ops repo.                                                                 |
| API keys               | Stored as Argon2id (m=64MB, t=3, p=4) hashes; only displayed once at creation. Key format `ilk_live_<28b base32>`.                                                     |
| PII redaction          | Two layers: (1) Deepgram `redact=pci,ssn,numbers` flags; (2) Gemini second pass that masks emails/phones in derived artifacts. Tenant-controlled toggle.               |
| CSRF                   | Server Actions are POST-only; Next.js enforces origin header for actions. Custom origin check `requireSameOrigin(req)` on Route Handlers using state-changing methods. |
| Rate limits            | Upstash Redis sliding window; per-IP (60 rpm) + per-org (plan-based). Cloudflare WAF in front.                                                                         |
| Audit log              | Append-only `audit_log` table; one row per sensitive action (member add/remove, role change, API key create, integration connect, data export).                        |
| Data export & deletion | `POST /api/v1/orgs/export` produces a zip in R2; `POST /api/v1/orgs/purge` hard-deletes within 7 days.                                                                 |

---

## 12. Reliability and Operations

### 12.1 SLOs

| SLO                             | Target        | Window      |
| ------------------------------- | ------------- | ----------- |
| Web availability                | 99.5%         | 30d rolling |
| Processing latency (1h meeting) | p95 <= 10 min | 7d rolling  |
| Chat first-token                | p95 <= 2 s    | 7d rolling  |
| Search latency                  | p95 <= 800 ms | 7d rolling  |

Error budget = `1 - SLO`. Burn-rate alerts at 2% in 1h and 5% in 6h via Sentry + PagerDuty.

### 12.2 Backups and DR

- **Postgres.** Neon Pro PITR, 7-day retention; nightly logical dump to R2 (cross-region).
- **R2.** Object versioning on; secondary bucket replication to an alternate region; weekly restore drill in staging.
- **Model outages.** Pro -> Flash fallback at the client wrapper; Deepgram -> AssemblyAI fallback at the STT adapter. We tolerate Gemini outage by queueing extraction for up to 2h before paging.

### 12.3 Idempotency and Outbox

- Every Trigger.dev task takes an idempotency key. Reruns are safe.
- The `jobs` table records `{ id, kind, meetingId, idempotencyKey, status, attempts, lastError, startedAt, endedAt }`.
- Webhook deliveries go through the outbox pattern: write delivery row in same transaction as state change; a dispatcher worker drains it.

```sql
create unique index jobs_idem on jobs (org_id, idempotency_key);
```

---

## 13. Testing Strategy

| Layer       | Tool                      | Scope                                                                                                                                                          |
| ----------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit        | Vitest                    | Pure utilities, Zod schemas, RRF math, RLS helpers.                                                                                                            |
| Integration | Vitest + Neon branch      | Server Actions against a real Postgres branch; spun up per PR.                                                                                                 |
| E2E         | Playwright                | Critical flows: sign-up -> create org -> upload meeting -> view summary -> ask chat.                                                                           |
| LLM evals   | Custom + Gemini Batch API | Nightly run against a 50-meeting golden set with hand-labeled summaries, action items, decisions. Metrics: ROUGE-L, action-item precision/recall, decision F1. |
| Load        | k6                        | `/api/v1/chat/messages` and `/api/v1/search` to 50 rps sustained; alert if p95 > target.                                                                       |
| Security    | Snyk + manual review      | Dep scanning + a security review skill run on every release.                                                                                                   |

CI gates: tests must pass, types must check, lint clean, evals must not regress > 3% on any metric.

---

## 14. Deployment and Environments

| Env        | Web                            | DB                         | Jobs                    | Storage               | Notes                                                                |
| ---------- | ------------------------------ | -------------------------- | ----------------------- | --------------------- | -------------------------------------------------------------------- |
| Local      | `next dev` in `docker-compose` | Local Postgres + pgvector  | `trigger.dev dev`       | MinIO (R2-compatible) | Stripe mock + Clerk dev keys.                                        |
| Preview    | Vercel preview                 | Neon branch (auto, per PR) | Trigger.dev preview env | R2 preview bucket     | One branch per PR; auto-cleanup after merge.                         |
| Staging    | Vercel staging domain          | Neon `staging` branch      | Trigger.dev staging     | R2 staging            | Mirrors prod config; receives canary deploys 24h before prod.        |
| Production | Vercel prod                    | Neon prod                  | Trigger.dev prod        | R2 prod               | Blue/green via Vercel aliasing; 5-min smoke tests before alias flip. |

CI/CD via GitHub Actions: lint -> typecheck -> test -> build -> deploy preview. Production deploy is gated by a manual approval and the staging smoke-test results.

---

## 15. Open Questions and Decisions Log

| #   | Topic                              | Status                                               | Notes                                                                                                                |
| --- | ---------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 1   | Migrate vectors out of pgvector    | Open                                                 | Trigger: vector rows > 50M, ANN p95 > 250 ms, or rerank quality plateaus. Candidates: Turbopuffer, Pinecone, Qdrant. |
| 2   | Live API (`gemini-2.5-flash-live`) | Deferred                                             | Needs WebRTC infrastructure and stricter PII story. Re-eval after v1.2.                                              |
| 3   | Cross-encoder reranker             | Decided (Cohere primary, Voyage fallback)            | Revisit if Gemini ships a reranker SKU.                                                                              |
| 4   | Multi-region                       | Deferred                                             | Single region (US-East) at launch. EU residency is a top-3 enterprise ask.                                           |
| 5   | Bring-your-own LLM                 | Open                                                 | Customers want Azure OpenAI / on-prem; would require routing layer + per-org config.                                 |
| 6   | Calendar ingestion                 | Planned                                              | Google + Microsoft Graph; auto-create meeting shells.                                                                |
| 7   | Speaker identity resolution        | Heuristic now (talk-time + email matching), ML later | Re-eval if precision < 0.85 on QA dataset.                                                                           |
| 8   | Action-item write-back conflicts   | Open                                                 | Two-way sync with Jira: who wins on conflict? Current default: external system.                                      |

---

## Related Documents

- **FEATURES.md** - product-level feature catalogue, including which surfaces use which extraction.
- **PRODUCT_DOC.md** - user-facing narrative, personas, and JTBD.
- **TECH_STACK.md** - deep dive on each technology choice with rationale and alternatives considered.
- **GEMINI_INTEGRATION.md** - prompts, schemas, thinking budgets, and caching strategy in full detail.
- **FOLDER_STRUCTURE.md** - exact `src/` layout and naming conventions.
- **CODING_STANDARDS.md** - TypeScript, React, Drizzle, and testing conventions enforced in CI.
