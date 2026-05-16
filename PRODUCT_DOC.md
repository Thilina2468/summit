# InsightLoop — Product Documentation

> Version: 1.0
> Status: Living document
> Audience: Engineers, product, design, GTM, and prospective stakeholders

---

## 1. Overview

InsightLoop is an AI-powered meeting intelligence platform that converts meeting recordings — video, audio, or pre-existing transcripts — into structured, searchable, and citable organizational memory. Where most tools stop at a transcript and a generic summary, InsightLoop extracts the structural artifacts that organizations actually rely on: decisions, action items, topics, speaker contributions, and (critically) **changes** between meetings. The output is a long-lived, queryable knowledge graph layered with retrieval-augmented chat, so a user can ask "what did the team decide about pricing last quarter, and what changed since?" and receive a cited, time-anchored answer.

---

## 2. Problem statement

Modern teams record everything but retrieve almost nothing. A typical knowledge worker sits through 12–20 hours of meetings per week; weeks later, the only artifacts that survive are scattered Slack messages and a half-edited Notion page. Generic AI summarizers (Otter, Fireflies, Fathom, native Zoom/Teams summaries) make this worse, not better, because they:

- Produce **point-in-time summaries** that decay the moment the meeting ends. A summary from week 3 has no idea what was decided in week 1, contradicted in week 2, or revisited in week 4.
- **Flatten structure**. "Action items" and "decisions" are emitted as bullet points inside a markdown blob, not as first-class entities that can be assigned, tracked, or queried.
- **Hallucinate without citation**. There is no way to verify that the bullet "We agreed to ship by Q3" actually maps to a moment in the recording.
- **Have no cross-meeting reasoning**. Each meeting is an island. There is no concept of "Topic X across the last 6 standups."
- **Treat the transcript as the product** rather than the raw material for a memory system.

InsightLoop is built on the inverted premise: the transcript is feedstock, the memory is the product.

---

## 3. Vision & positioning

**Long-term vision.** Every meeting an organization holds becomes a verifiable, queryable, time-aware artifact in a shared institutional brain. Five years in, a new hire's first question — "why did we choose Postgres over DynamoDB?" — has an answer with a citation, a timestamp, and a list of who was in the room.

**Positioning.** InsightLoop is not a notetaker. It is a **meeting memory system**.

| Competitor              | Primary positioning              | Where they stop                         | Where InsightLoop continues                                                |
| ----------------------- | -------------------------------- | --------------------------------------- | -------------------------------------------------------------------------- |
| Otter.ai                | Live transcription + summary     | Per-meeting notes                       | Cross-meeting memory, change detection, structured entities                |
| Fireflies.ai            | Searchable transcripts + CRM     | CRM sync of bullets                     | First-class Decision/Action/Change graph with citations                    |
| Granola                 | Notepad augmented by AI          | Personal note assist                    | Org-wide shared memory with RBAC and roll-ups                              |
| Fathom                  | Sales call recorder              | Vertical-specific call summaries        | Domain-agnostic; covers research, education, and operations                |
| MS Teams Copilot / Zoom | Native vendor summaries          | Per-meeting recap inside their silo     | Vendor-neutral, portable memory across Zoom, Meet, Teams, and uploads      |

The three pillars that no incumbent owns simultaneously:

1. **Meeting Memory** — meetings are nodes in a persistent graph, not throwaway artifacts.
2. **Change Detection** — when a decision is revised, an action item slips, or a topic re-emerges, the system surfaces the delta.
3. **Cross-meeting Intelligence** — a chatbot that reasons over the entire history with citation-grade fidelity.

---

## 4. Target users & personas

InsightLoop targets four primary personas at launch. They share a common pain (meetings produce knowledge that evaporates) but have meaningfully different jobs-to-be-done.

### Persona 1 — Priya, the Project Lead
- **Role:** Engineering manager, 8-person team, 18 hours of meetings/week.
- **Job:** Track decisions across sprint planning, retros, and architecture reviews. Spot when a decision drifts.
- **Pain:** "We agreed something three weeks ago, but now half the team remembers it differently."
- **InsightLoop value:** Decision timeline view + change-detection alerts in Slack.

### Persona 2 — Dr. Mahmoud, the Research Supervisor
- **Role:** PI of a research lab, 6 PhD students, weekly 1:1s + group meetings.
- **Job:** Remember each student's progress and prior commitments across long-running projects.
- **Pain:** "I cannot hold six parallel research threads in my head."
- **InsightLoop value:** Per-student topic timelines, action item carry-over, citation back to recorded discussion.

### Persona 3 — Sara, the Seminar / Program Staff
- **Role:** Operations lead for a fellowship program with weekly seminars.
- **Job:** Produce attendee-facing recaps, capture Q&A, and extract themes across a 12-week cohort.
- **Pain:** Manual recap-writing consumes 4 hours per session.
- **InsightLoop value:** Auto-generated, brand-tunable recaps; cohort-level theme analysis.

### Persona 4 — Adel, the Student / Intern
- **Role:** First-year analyst or graduate student, expected to "catch up."
- **Job:** Onboard into a team or lab whose context lives in 200 hours of past meetings.
- **Pain:** No way to ask "what was decided about X before I joined?"
- **InsightLoop value:** RAG chat over org history, scoped by RBAC.

---

## 5. Core value proposition

What users actually get when they adopt InsightLoop:

- **A transcript they can trust** — diarized, timestamped, speaker-attributed, with confidence scores.
- **Decisions as first-class objects** — each with rationale, dissenters, and a citation back to the audio moment.
- **Action items that survive** — assignable, due-date-aware, carried across meetings, sync-ready for Linear / Jira / Notion.
- **Change detection** — automatic surfacing of revisions: "Decision D-204 was reversed in meeting M-417."
- **Cross-meeting chat** — ask anything across the org's recorded history; answers cite source segments.
- **Topic timelines** — track how "pricing strategy" or "Project Nimbus" evolved over weeks or quarters.
- **Brand-tunable recaps** — share-ready summaries in the org's voice.
- **Privacy-respecting by default** — PII redaction, per-meeting visibility, hard delete with TTL.

---

## 6. Product principles

Seven principles guide every product and engineering decision. When tradeoffs arise, earlier principles outrank later ones.

1. **Cite or it didn't happen.** Every AI-generated claim must be traceable to a transcript segment with a timestamp. No citation, no claim.
2. **Memory > Summaries.** A summary is a side-effect; the memory graph is the product. Optimize for the graph.
3. **Decisions over Discussion.** Extracting one correct decision beats summarizing ten minutes of debate.
4. **Latency is a feature.** Time-to-first-insight is a leading indicator of activation. Stream early, optimize relentlessly.
5. **Privacy by default.** Opt-in sharing, opt-out training. The org owns its data; we are a custodian.
6. **Vendor neutrality at the edges.** Source files (audio, video) and exports (decisions, transcripts) are portable. Lock-in is a feature for us, not for the customer.
7. **Quality is measurable.** Every AI feature ships with an eval harness and a golden dataset. If we cannot measure it, we cannot improve it.

---

## 7. End-to-end user journey

The journey below walks a new user from zero to a queryable meeting one week later.

### Step 1 — Onboarding
The user signs up via Clerk (email, Google, or SAML/SSO via WorkOS for enterprise). On first login they are guided through three setup steps: (a) create or join an Organization, (b) connect optional calendar / video sources (Zoom, Google Meet, Teams), (c) configure default privacy posture (private / team / org-wide).

### Step 2 — Capture or upload
The user either (a) connects a calendar so the InsightLoop bot auto-joins meetings, or (b) drags a recording (mp4, mp3, m4a, wav, or .txt transcript) into the upload panel. Files stream directly to Cloudflare R2 via a presigned URL; the client never proxies bytes through the Next.js server. A `Meeting` row is created in Neon Postgres with `status = 'queued'`.

### Step 3 — Processing
A Trigger.dev job is fired. Stages run sequentially with internal parallelism (see Section 11). The user sees a live progress UI streamed via Server-Sent Events: `uploaded → transcribing → diarizing → extracting → embedding → ready`. First insights (a partial summary and detected action items) typically appear within 90 seconds; full processing of a 60-minute meeting completes in under 5 minutes p50.

### Step 4 — Review
The user lands on the Meeting Detail page: synchronized transcript + video player, speaker chips, a structured panel with Decisions, Action Items, Highlights, and Topics. Each extracted entity is clickable and seeks the player to the source moment. The user can edit, accept, reject, or merge entities. Edits are versioned.

### Step 5 — Distribute
A one-click recap is generated in the org's tone (configurable in settings). The user can share via a signed public link, post to a Slack channel, email attendees, or push action items to Linear/Jira/Notion.

### Step 6 — Ask (next week, or next quarter)
The user opens the chat panel and asks: "What did we decide about the database migration, and what's still open?" The Vercel AI SDK streams a response built from a RAG pipeline over pgvector embeddings, with inline citations. Each citation is a deep-link to the originating meeting at the relevant timestamp.

### Step 7 — Integrate
Action items synced to Linear update their status back to InsightLoop via webhook. Decisions can be pinned to a Notion page. The org's institutional memory compounds.

---

## 8. Feature catalog (one-line per feature)

See `FEATURES.md` for full depth. Headline features:

- **Multi-source ingestion** — video, audio, transcript, calendar-auto-capture.
- **Diarized transcription** — Deepgram Nova-3 primary, AssemblyAI Universal-2 fallback.
- **Structured extraction** — Decisions, Action Items, Highlights, Topics, Risks.
- **Speaker identity** — per-org speaker registry with voice fingerprinting.
- **Change detection** — diffs across meetings within the same Topic.
- **RAG chat** — citation-grade, scoped by RBAC.
- **Live meeting mode** — Gemini Live API for in-meeting Q&A.
- **Recap generation** — brand-tunable, multi-format.
- **Integrations** — Slack, Linear, Jira, Notion, Google Calendar, Zoom, Teams, Meet.
- **Analytics dashboard** — meeting load, talk-time, decision velocity.
- **Public share links** — signed, expiring, watermarked.
- **Granular export** — JSON, Markdown, SRT, VTT.

---

## 9. System overview

```mermaid
graph LR
  Client[Browser / Mobile Web] -->|HTTPS| Edge[Next.js 15 App Router on Vercel]
  Edge -->|Server Actions| API[Server Action Layer]
  API -->|Auth| Clerk[Clerk + WorkOS]
  API -->|SQL| Neon[(Neon Postgres + pgvector)]
  API -->|Presigned PUT| R2[(Cloudflare R2)]
  API -->|Enqueue| Trigger[Trigger.dev]
  Trigger -->|STT primary| Deepgram[Deepgram Nova-3]
  Trigger -->|STT fallback| Assembly[AssemblyAI Universal-2]
  Trigger -->|LLM| Gemini[Google Gemini 2.5 Pro / Flash / Flash-Lite]
  Trigger -->|Embeddings| GeminiEmb[gemini-embedding-001]
  Trigger -->|Batch jobs| GeminiBatch[Gemini Batch API]
  Trigger -->|Write| Neon
  Trigger -->|Write| R2
  Edge -->|Stream tokens| AISDK[Vercel AI SDK]
  AISDK -->|RAG| Neon
  AISDK -->|Gen| Gemini
  Edge -->|SSE progress| Client
  Live[Live Meeting Bot] -->|WebSocket| GeminiLive[Gemini Live API]
  Live -->|Write| Neon
```

Key properties:

- **Stateless app tier.** Next.js Server Actions are pure orchestration. All heavy lifting is offloaded to Trigger.dev so HTTP requests never exceed 30 s.
- **Two-database posture.** Neon Postgres for relational + vector; R2 for object storage. No third datastore.
- **Streaming first.** Both ingest progress (SSE) and chat responses (AI SDK) stream tokens to the client.

---

## 10. Data model summary

The core entities and their relationships, simplified:

```mermaid
erDiagram
  Org ||--o{ Membership : has
  User ||--o{ Membership : has
  Org ||--o{ Meeting : owns
  Meeting ||--|| Transcript : has
  Transcript ||--o{ TranscriptSegment : contains
  TranscriptSegment }o--|| Speaker : spoken_by
  Org ||--o{ Speaker : registers
  Meeting ||--o{ Summary : has
  Meeting ||--o{ Highlight : has
  Meeting ||--o{ ActionItem : has
  Meeting ||--o{ Decision : has
  Meeting ||--o{ Topic : has
  Topic ||--o{ Change : has
  TranscriptSegment ||--o{ Embedding : has
  User ||--o{ Conversation : owns
  Conversation ||--o{ ChatMessage : contains
```

A representative shape (Drizzle-style, abbreviated):

```ts
// Decision — the canonical first-class entity
{
  id: 'dec_01HW...',
  orgId: 'org_...',
  meetingId: 'mtg_...',
  topicId: 'top_...',           // grouping for change detection
  title: 'Adopt Neon as primary Postgres',
  rationale: 'Branching for preview envs + pgvector native',
  decidedBy: ['usr_a','usr_b'],
  dissenters: ['usr_c'],
  citations: [
    { segmentId: 'seg_...', startMs: 1842000, endMs: 1879000 }
  ],
  status: 'active',             // active | revised | reversed
  supersedes: null,
  createdAt: '2026-05-10T14:02:11Z',
  embedding: vector(3072),
}
```

`Change` is the system's distinctive entity: a typed delta linking two versions of the same Decision, ActionItem, or Topic across meetings, with a generated natural-language description and an attributed source segment.

---

## 11. Processing pipeline

A meeting moves through eight stages from upload to chat-ready. Each stage has a primary model, a fallback strategy, and a target latency. All stages run inside a single Trigger.dev task tree so retries and observability are uniform.

```mermaid
flowchart TD
  A[1. Upload] --> B[2. Preflight]
  B --> C[3. Transcription]
  C --> D[4. Diarization & Speaker ID]
  D --> E[5. Segmentation & Topic Detection]
  E --> F[6. Structured Extraction]
  F --> G[7. Embedding & Indexing]
  G --> H[8. Change Detection & Recap]
  H --> I[Ready]
```

| # | Stage                          | Model / Service                                    | Fallback                                | p50 latency (60-min meeting) |
| - | ------------------------------ | -------------------------------------------------- | --------------------------------------- | ---------------------------- |
| 1 | Upload                         | Direct-to-R2 presigned PUT                         | Multipart resume                        | ~15 s (client upload)        |
| 2 | Preflight                      | ffmpeg (audio extract, normalize, chunk)           | Skip on transcript-only                 | ~8 s                         |
| 3 | Transcription                  | Deepgram Nova-3                                    | AssemblyAI Universal-2                  | ~45 s                        |
| 4 | Diarization & Speaker ID       | Deepgram diarization + pgvector voice match        | Heuristic turn-taking                   | ~10 s                        |
| 5 | Segmentation & Topic Detection | Gemini 2.5 Flash-Lite                              | Rule-based on pauses                    | ~12 s                        |
| 6 | Structured Extraction          | Gemini 2.5 Pro (structured output mode)            | Gemini 2.5 Flash with retry             | ~35 s                        |
| 7 | Embedding & Indexing           | `gemini-embedding-001` via Batch API               | On-demand sync embedding                | ~20 s (batch amortized)      |
| 8 | Change Detection & Recap       | Gemini 2.5 Flash + Topic-scoped retrieval          | Skip change detection on first meeting  | ~25 s                        |

Total p50 ≈ 170 s for a 60-minute meeting. p95 is bounded at 300 s by aggressive chunking and parallelism across stages 5–8.

**Cost optimization.** Stage 3 uses Deepgram (cheaper, faster) before falling back to AssemblyAI. Stage 6 uses Gemini 2.5 Pro only for high-stakes extraction (Decisions, Action Items); Highlights and Topics use Flash. Stage 7 uses the Batch API at 50% discount, with a 10-minute deadline that aligns with overall p95.

---

## 12. AI features summary

| Feature                | Primary model            | Why this model                              | Cost optimization                                        |
| ---------------------- | ------------------------ | ------------------------------------------- | -------------------------------------------------------- |
| Transcription          | Deepgram Nova-3          | Best accuracy / latency / $ for English     | AssemblyAI Universal-2 fallback for non-English          |
| Topic segmentation     | Gemini 2.5 Flash-Lite    | Cheapest viable model for structured tags   | Cached by content hash                                   |
| Decision extraction    | Gemini 2.5 Pro           | Reasoning + structured-output reliability   | Only Pro for Decisions; Flash for everything else        |
| Action item extraction | Gemini 2.5 Pro           | Assignee + due-date reasoning               | Schema-constrained output reduces re-tries               |
| Summarization / recap  | Gemini 2.5 Flash         | Quality is sufficient at 1/10th cost of Pro | Prompt-caching of org style guide                        |
| Embeddings             | `gemini-embedding-001`   | 3072-dim, multilingual, MRL truncatable     | Batch API for 50% discount; truncate to 1024 for storage |
| RAG chat               | Gemini 2.5 Flash         | Streaming latency under 800 ms p50          | Prompt cache for system prompt + RBAC scope              |
| Live meeting Q&A       | Gemini Live API          | Bidirectional audio streaming               | Session-scoped, no persistence by default                |
| Change detection       | Gemini 2.5 Flash         | Two-document diff reasoning                 | Triggered only when Topic match score > 0.82             |

---

## 13. Security, privacy, compliance

**Authentication.** Clerk for B2C and B2B-self-serve flows; WorkOS for enterprise SAML / SCIM. Sessions are JWT-backed, 15-minute access tokens with rotating refresh.

**Authorization.** Role-based access control at the Org level: Owner, Admin, Member, Viewer. Meeting visibility is one of `private`, `team`, `org`. Every Server Action and RAG query is wrapped by a `requireMembership(orgId, minRole)` guard. Row-level enforcement is performed in application code and double-checked by Drizzle query helpers; pgvector queries are always pre-filtered by `orgId`.

**Data residency.** Default region is US-East (Neon `us-east-2`, R2 ENAM). EU customers can opt into `eu-central` at provisioning. Region is fixed at Org creation and is part of every URL.

**Encryption.** TLS 1.3 in transit. At rest: AES-256 in Neon and R2 (managed). Object-level encryption keys for sensitive uploads can be customer-supplied via BYOK on the Enterprise tier.

**PII redaction.** A redaction pass runs after Stage 3 (transcription) using Deepgram's PII redaction + a Gemini Flash-Lite review. Redacted spans are stored separately with a per-Org-encrypted reveal key; default UI shows redacted text. Categories: emails, phone numbers, SSN, credit card, addresses, and configurable per-Org custom patterns.

**Retention.** Default 365 days for transcripts, 90 days for raw media. Org Owners can set retention to as low as 7 days or as high as 7 years. Hard delete is honored within 30 days, including vector indexes and Trigger.dev artifacts.

**Compliance.** SOC 2 Type II in progress (target: Q4 2026). GDPR: DSAR self-service in user settings (export + delete). HIPAA: Enterprise-only, requires BAA and HIPAA-isolated infra (separate Neon project, R2 bucket, and Trigger.dev account). Audit logs are append-only and retained 7 years on Enterprise.

---

## 14. Observability & quality

**LLM tracing.** Every Gemini call is wrapped with Langfuse (primary) and mirrored to LangSmith for cross-checks during eval runs. Traces include the full prompt, model, latency, token counts, and the resulting structured output, scoped to a `meetingId` and `userId`.

**Error tracking.** Sentry for the Next.js app and Trigger.dev workers; Highlight for session replay on the chat UI (PII-masked by default).

**Eval framework.** Three tiers:

1. **Golden dataset** — 200 hand-annotated meetings spanning standups, retros, research, and seminars. Frozen for regression.
2. **Online evals** — Each prod extraction sample-tagged at 1% for grading by Gemini 2.5 Pro acting as judge, with weekly human spot-check.
3. **Synthetic adversarial set** — 50 meetings designed to trip hallucinations (ambiguous decisions, overlapping speakers, multilingual code-switching).

Tracked metrics: action-item F1, decision precision/recall, citation accuracy (% of citations whose timestamp falls within the cited segment), and recap faithfulness (judged 1–5).

---

## 15. Pricing model (placeholder)

> Placeholder — final pricing to be set by product/GTM.

| Tier        | Price                | Limits                                              | Notable features                                    |
| ----------- | -------------------- | --------------------------------------------------- | --------------------------------------------------- |
| Free        | $0                   | 3 meetings/mo, 60 min/meeting, 14-day retention     | Core extraction, single-user, no integrations       |
| Pro         | $X / user / month    | Unlimited meetings, 4 hr/meeting, 365-day retention | RAG chat, integrations, recap branding              |
| Team        | $Y / user / month    | Pro + speaker registry, change detection, analytics | Shared workspaces, Slack/Linear/Jira/Notion sync    |
| Enterprise  | Custom               | Team + SAML, SCIM, BYOK, BAA, HIPAA isolation       | Audit logs, custom retention, dedicated region      |

---

## 16. Success metrics

The product is steered by six headline metrics:

1. **Activation rate** — % of new orgs that process at least one meeting and ask at least one chat question within 7 days. Target: 55%.
2. **Weekly Active Orgs (WAO)** — distinct orgs with ≥1 meeting processed in the trailing 7 days.
3. **Processing success rate** — % of uploads reaching `status = ready` without manual retry. Target: ≥ 99.0%.
4. **Summary quality score** — rolling mean recap faithfulness from online eval. Target: ≥ 4.3 / 5.
5. **Time-to-first-insight (TTFI)** — median seconds from upload-complete to first streamed extraction surfacing in UI. Target: ≤ 90 s p50.
6. **Chatbot answer satisfaction** — thumbs-up rate on chat responses, weighted by query depth. Target: ≥ 78%.

Secondary metrics: action-item completion rate (synced to Linear/Jira), decision-revision rate (a proxy for change-detection usage), and seats-per-org growth.

---

## 17. Risks & mitigations

| Risk                                           | Likelihood | Impact | Mitigation                                                                                          |
| ---------------------------------------------- | ---------- | ------ | --------------------------------------------------------------------------------------------------- |
| LLM hallucination in Decisions / Action Items  | High       | High   | Mandatory citation; schema-constrained output; eval gate before prompt changes ship to prod         |
| Provider rate limits (Gemini, Deepgram)        | Medium     | High   | Multi-region quotas; Batch API for non-urgent embeddings; AssemblyAI fallback for STT               |
| Vendor lock-in to Gemini                       | Medium     | Medium | Model interface abstracted behind internal `LLMClient`; quarterly bake-off vs OpenAI and Anthropic   |
| PII liability                                  | Medium     | High   | Default-on redaction; per-Org reveal keys; SOC 2 / GDPR / HIPAA postures                            |
| Long-meeting timeouts (4+ hours)               | Medium     | Medium | Chunked transcription; map-reduce extraction; Batch API for embeddings; warn user above 3 hours    |
| Multi-language and code-switching quality      | High       | Medium | AssemblyAI Universal-2 fallback for non-English; per-language eval slices; explicit language hints |
| Cost overruns on Gemini 2.5 Pro                | Medium     | Medium | Pro used only for Decisions / Action Items; prompt caching; monthly budget alarms per Org          |
| Calendar bot UX (auto-join social friction)    | Medium     | Medium | Explicit attendee notice; opt-out per meeting; org-wide policy controls                            |

---

## 18. Glossary

- **Decision** — A first-class entity capturing a choice made in a meeting, with rationale, participants, dissenters, and citation to the source segment.
- **Action Item** — A commitment with an assignee, due date, and status, tracked across meetings and optionally synced to an external tracker.
- **Highlight** — A short, citation-anchored excerpt deemed notable by the model (a strong claim, a key question, a turning point).
- **Topic** — A semantic cluster that groups related discussions across one or many meetings; the unit over which change detection operates.
- **Change** — A typed delta between two versions of a Decision, Action Item, or Topic across time, with a natural-language description.
- **Speaker** — A registered identity within an Org, with optional voice fingerprint, mapped to TranscriptSegments via diarization.
- **Segment** — A continuous span of transcript attributed to one Speaker, with start/end timestamps and a confidence score.
- **Org** — The top-level tenant. All authorization, retention, and residency settings are scoped to an Org.
- **RAG** — Retrieval-Augmented Generation. The chat pipeline retrieves Org-scoped segments via pgvector before generation, ensuring grounded, citable responses.
- **Diarization** — The process of partitioning audio into segments attributed to distinct speakers ("who spoke when"), prior to identity resolution.

---

## See also

- [`FEATURES.md`](./FEATURES.md) — full feature catalog with depth and edge cases
- [`DESIGN.md`](./DESIGN.md) — visual system, IA, and key user flows
- [`TECH_STACK.md`](./TECH_STACK.md) — chosen technologies and rationale
- [`GEMINI_INTEGRATION.md`](./GEMINI_INTEGRATION.md) — Gemini-specific prompts, schemas, and caching
- [`FOLDER_STRUCTURE.md`](./FOLDER_STRUCTURE.md) — repository layout
- [`CODING_STANDARDS.md`](./CODING_STANDARDS.md) — style, testing, and review conventions
