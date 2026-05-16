# InsightLoop Technology Stack

> InsightLoop turns meeting recordings into structured organizational memory — summaries, decisions, action items, cross-meeting change tracking, and a RAG chatbot — delivered as a multi-tenant SaaS. This document is the canonical record of every technology choice, the rationale behind it, alternatives that were evaluated, and the trade-offs we accepted.

---

## 1. At-a-glance Summary

| Layer                  | Choice                   | Version      | Why                                                               |
| ---------------------- | ------------------------ | ------------ | ----------------------------------------------------------------- |
| Runtime                | Node.js                  | 22 LTS       | Native fetch, stable LTS through Apr 2027, full ESM, V8 11.x perf |
| Language               | TypeScript               | 5.7+         | Strict mode, satisfies, const type params, decorators stage-3     |
| Package manager        | pnpm                     | 9.x          | Content-addressable store, fastest installs, monorepo native      |
| Monorepo               | Turborepo                | 2.x          | Remote cache, task pipelines, Rust-fast                           |
| Web framework          | Next.js                  | 15.x         | App Router, RSC, Server Actions, Partial Prerendering, Turbopack  |
| UI library             | React                    | 19.x         | Compiler-ready, Actions, useOptimistic, useFormStatus             |
| Styling                | Tailwind CSS             | 4.x          | Oxide engine, CSS-first config, native cascade layers             |
| Component primitives   | shadcn/ui + Radix        | latest / 1.x | Owned source, accessibility baked in                              |
| Icons                  | Lucide                   | 0.4x         | Tree-shakeable, consistent, MIT                                   |
| Animation              | Framer Motion            | 11.x         | Layout animations, gesture support                                |
| Charts                 | Recharts (Visx escape)   | 2.x / 3.x    | SVG, declarative, React-native                                    |
| Streaming UI           | Vercel AI SDK            | 5.x          | Provider-agnostic, RSC streams, generative UI                     |
| i18n                   | next-intl                | 3.x          | App Router native, ICU MessageFormat                              |
| Theming                | next-themes              | 0.4.x        | SSR-safe dark mode                                                |
| Client state           | Zustand                  | 5.x          | Minimal, no provider, slice-friendly                              |
| Server cache (client)  | TanStack Query           | 5.x          | Only for paginated client lists                                   |
| Forms                  | react-hook-form + Zod    | 7.x / 3.x    | Uncontrolled, schema-first                                        |
| Long jobs              | Trigger.dev              | v3           | Durable TS-native workflows                                       |
| Database               | Neon Postgres            | 16           | Serverless, branching per PR, pgvector                            |
| ORM                    | Drizzle ORM              | 0.36+        | SQL-shaped, edge-safe, type-perfect                               |
| Vector index           | pgvector HNSW            | 0.8+         | Co-located with relational data                                   |
| Object storage         | Cloudflare R2            | n/a          | S3-compatible, zero egress                                        |
| Auth                   | Clerk + WorkOS           | latest       | B2C orgs + B2B SAML/SCIM                                          |
| LLM                    | Google Gemini 2.5 family | GA           | Multimodal video, 1M context, caching                             |
| Embeddings             | gemini-embedding-001     | GA           | 1536-d Matryoshka                                                 |
| Reranker               | Cohere Rerank            | 3.5          | Best multilingual quality                                         |
| STT                    | Deepgram Nova-3          | n/a          | Fast/cheap diarization                                            |
| STT fallback           | AssemblyAI Universal-2   | n/a          | Accuracy + PII redaction                                          |
| Email                  | Resend + React Email     | latest       | DX, deliverability                                                |
| Payments               | Stripe                   | 2024-11 API  | Subs + usage-based                                                |
| Observability          | OTel + Sentry + Langfuse | latest       | Errors, traces, LLM evals                                         |
| Feature flags          | Vercel Flags SDK         | latest       | Edge-evaluated                                                    |
| Product analytics      | PostHog                  | latest       | Replay + flags + funnels                                          |
| Rate limit             | Upstash Redis            | latest       | Edge-friendly, sliding window                                     |
| Lint/format            | ESLint 9 + Prettier 3    | 9.x / 3.x    | Flat config, fast                                                 |
| Unit/integration tests | Vitest                   | 2.x          | Vite-native, fast                                                 |
| E2E                    | Playwright               | 1.49+        | Multi-browser, trace viewer                                       |
| Git hooks              | Lefthook                 | 1.x          | Faster than husky                                                 |
| Versioning             | Changesets               | 2.x          | Independent versioning                                            |
| CI/CD                  | GitHub Actions + Vercel  | n/a          | Standard cloud-native pipeline                                    |
| Env validation         | @t3-oss/env-nextjs       | 0.11+        | Build-time Zod-validated env                                      |

---

## 2. Runtime and Language

### Node.js 22 LTS

- **Choice:** Node.js 22 LTS (Active LTS until October 2025, Maintenance until April 2027).
- **Why it won:** Stable `fetch` and `WebSocket` globals, V8 12.4 performance, native `--watch`, `node:test` available if needed, full ESM stable, OpenSSL 3.x.
- **Alternatives considered:**

  | Option      | Verdict                                                                                |
  | ----------- | -------------------------------------------------------------------------------------- |
  | Bun 1.x     | Faster cold starts but Trigger.dev v3 and Vercel target Node; ecosystem still maturing |
  | Deno 2      | Excellent DX but npm compat layer adds risk for our deps                               |
  | Node 20 LTS | Older; missing `WebSocket` global stable, lose 9 months of LTS                         |

- **Trade-offs:** We accept Node's startup cost over Bun because we run on Vercel and Trigger.dev, both of which run Node natively. We will revisit Bun for self-hosted scenarios once Trigger.dev publishes a Bun-tested runtime.
- **Integration notes:** Engines pinned in `package.json`: `"engines": { "node": ">=22.11.0 <23" }`.
- **License:** MIT.
- **Cost notes:** Free runtime; cost is the host (Vercel / Trigger.dev).

### TypeScript 5.7+

- **Choice:** TypeScript 5.7 minimum, with `"strict": true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`.
- **Why it won:** TS is non-negotiable for a codebase this size; 5.7 brings `--noUncheckedSideEffectImports`, better `satisfies` narrowing, faster project references.
- **Alternatives considered:** None seriously. Flow is dead, JSDoc-only is a productivity tax at this scale.
- **Trade-offs:** Compile time is real; mitigated by Turborepo remote cache and TS project references.
- **License:** Apache 2.0.

### pnpm 9 and Turborepo 2

- **Choice:** pnpm 9 as package manager, Turborepo 2 for task orchestration.
- **Why it won:**
  - pnpm content-addressable store gives 2-3x install speed vs npm/yarn and prevents phantom deps.
  - Turborepo 2 has incremental Rust-based scheduler, remote cache via Vercel, and first-class pnpm workspaces.
- **Alternatives considered:**

  | Option              | Why not                                                              |
  | ------------------- | -------------------------------------------------------------------- |
  | npm workspaces + nx | Nx is heavier; we don't need plugin ecosystem                        |
  | Bun workspaces      | Tied to Bun runtime risk                                             |
  | Lerna               | Effectively unmaintained pre-2023, then revived; we prefer Turborepo |
  | Moonrepo            | Smaller community                                                    |

- **Trade-offs:** Turborepo remote cache requires Vercel account (cheap); we accept that lock-in for the DX.
- **License:** MIT.

---

## 3. Frontend

### Next.js 15 + React 19

- **Choice:** Next.js 15 with App Router, React Server Components by default, Server Actions for mutations, Partial Prerendering enabled.
- **Why it won:**
  - RSC dramatically reduces client bundle for our content-heavy meeting pages.
  - Server Actions remove a whole category of "API for the sake of API" code.
  - Partial Prerendering gives static shell + dynamic holes — perfect for dashboards.
  - Vercel deployment is one-click; PR previews ship automatically.
- **Alternatives considered:**

  | Option                 | Why not                                                         |
  | ---------------------- | --------------------------------------------------------------- |
  | Remix / React Router 7 | Excellent but RSC story is younger; less batteries for our case |
  | SvelteKit              | Different language; team has React skill                        |
  | TanStack Start         | Promising but pre-1.0                                           |
  | Nuxt                   | Vue ecosystem mismatch                                          |

- **Trade-offs:** App Router has a steeper learning curve and some quirks (caching defaults change between minors). We pin Next 15.x and read release notes before bumping.
- **License:** MIT.

### Styling and Components

| Tool             | Version    | Role                                               |
| ---------------- | ---------- | -------------------------------------------------- |
| Tailwind CSS     | 4.x        | Utility-first styling, Oxide engine, CSS variables |
| shadcn/ui        | latest CLI | Copy-in components we own                          |
| Radix Primitives | 1.x        | Accessibility-correct headless primitives          |
| Lucide React     | 0.4x       | Icon set                                           |
| Framer Motion    | 11.x       | Page transitions, list reorders                    |

We did not pick a heavyweight component library (Material UI, Mantine, Chakra) because shadcn/ui keeps the source in our repo — we own the components and can theme/refactor without fighting a library.

### Charts and Streaming UI

- **Recharts 2.x** is the default for bar/line/area dashboards. Visx 3 is reserved for custom force-directed graphs (e.g., decision-relationship network) where Recharts' abstractions fight us.
- **Vercel AI SDK 5** powers the chatbot streaming UI: `streamText`, `useChat`, generative UI (`createStreamableUI`). It abstracts the LLM provider so we can swap models per-route without touching client code.

### Internationalization and Theming

- **next-intl 3** for ICU messages and Server Component compatible translations.
- **next-themes 0.4** for SSR-safe dark mode without hydration flash.

---

## 4. Client State and Data Fetching

| Pattern                | Tool                                | When to use                         |
| ---------------------- | ----------------------------------- | ----------------------------------- |
| Server-rendered data   | RSC + `fetch` with Next.js cache    | Default for all reads               |
| Mutations              | Server Actions                      | Forms, buttons that change state    |
| Local UI state         | Zustand 5                           | Video player, chat panel open/close |
| Paginated client lists | TanStack Query 5                    | Search results, infinite scroll     |
| Forms                  | react-hook-form 7 + Zod 3 resolvers | All user input                      |

We explicitly do not use Redux, MobX, or Jotai. Zustand is enough for the small amount of cross-component state we have (player position, chat open, command palette).

---

## 5. Backend

### Next.js Route Handlers and Server Actions

- **Choice:** Next.js Route Handlers for streaming SSE (chat, audio progress), Server Actions for everything else.
- **Why it won:** Co-located with the frontend, type-safe end-to-end via TS imports, Vercel handles the runtime.

### Trigger.dev v3 for Long-Running Jobs

- **Choice:** Trigger.dev v3 for STT, embeddings, summarization pipelines.
- **Why it won:**
  - TypeScript-first SDK, durable tasks survive deploys.
  - Built-in retries, idempotency keys, queue concurrency limits per organization.
  - Self-host escape hatch (open-source license terms; see License Audit).
- **Alternatives considered:**

  | Option                      | Why not (primary)                                                  |
  | --------------------------- | ------------------------------------------------------------------ |
  | Inngest                     | Comparable; we preferred Trigger's task primitive and v3 batch API |
  | Cloudflare Workflows        | Vendor-tied to Workers, immature DX                                |
  | BullMQ + self-managed Redis | Operationally heavy; we don't want to babysit Redis                |
  | Temporal                    | Overkill; Java/Go ergonomics leak through                          |
  | AWS Step Functions          | JSON state machines are painful at scale                           |

- **Trade-offs:** Trigger.dev pricing scales with runs; mitigated by batching small tasks (e.g., per-paragraph embedding) into one durable run.
- **License:** Apache 2.0 for cloud SDK; self-host has commercial restrictions for resale (see audit).

### Optional tRPC

We default to Server Actions. tRPC is allowed _only_ when a non-Next client (e.g., a future mobile app or CLI) needs the same procedures. Even then we will likely prefer a thin REST layer over tRPC to keep external API surface stable.

---

## 6. Database and Storage

### Neon Postgres 16 + Drizzle ORM

- **Choice:** Neon Postgres 16 (serverless, branching) with Drizzle ORM 0.36+.
- **Why it won:**
  - **Neon:** Database branching per PR is the killer feature — every preview deploy gets its own isolated DB seeded from main. Auto-scale to zero on idle dev branches.
  - **Drizzle:** Looks like SQL, runs on the edge runtime, has perfect TypeScript inference, no decorators, no codegen step.
  - **pgvector:** HNSW index is now production-grade at our scale (< 100M vectors).
  - **Postgres FTS (tsvector + GIN):** Free BM25-shaped lexical search alongside vector search — true hybrid retrieval in one DB.
- **Alternatives considered:**

  | Option                          | Why not                                                    |
  | ------------------------------- | ---------------------------------------------------------- |
  | Supabase Postgres               | Great too; Neon branching wins for our PR workflow         |
  | PlanetScale (MySQL or Postgres) | No pgvector parity, no SAVEPOINT historically              |
  | RDS / Aurora                    | Heavier ops, no branching                                  |
  | Prisma                          | Slower queries, fatter binary, weak edge story             |
  | Kysely                          | Closer to Drizzle but smaller ecosystem                    |
  | Pinecone / Weaviate / Qdrant    | Splits data across two stores; we want one source of truth |

- **Trade-offs:** Neon cold starts (~300 ms) on idle compute; mitigated by pooled connection and keeping prod compute warm.
- **Integration notes:**
  - Schema lives in `packages/db/schema/*.ts`.
  - Migrations via Drizzle Kit (`drizzle-kit generate` + `drizzle-kit migrate`).
  - Row-Level Security policies enforce tenant isolation by `org_id`.
- **License:** Postgres (PostgreSQL License), pgvector (PostgreSQL License), Drizzle (Apache 2.0), Neon (commercial SaaS).

### Cloudflare R2 for Object Storage

- **Choice:** Cloudflare R2 for raw video/audio uploads, transcripts, and exported PDFs.
- **Why it won:** S3-compatible API, **zero egress fees** (huge for video streaming back to users), Workers integration if/when we add edge processing.
- **Alternatives considered:**

  | Option           | Why not                                              |
  | ---------------- | ---------------------------------------------------- |
  | AWS S3           | Egress costs explode with video                      |
  | Backblaze B2     | Cheaper still but smaller ecosystem                  |
  | Supabase Storage | Tied to Supabase Postgres choice we already rejected |

- **Integration notes:** Browser uploads use presigned PUT URLs generated by a Server Action; bucket policy denies public reads, signed GETs for playback (15-min TTL).
- **License:** Commercial SaaS.

---

## 7. Authentication

| Tool                         | Role                                               |
| ---------------------------- | -------------------------------------------------- |
| Clerk                        | Primary auth, organizations, RBAC, invites, MFA    |
| WorkOS                       | Add-on for enterprise SAML / SCIM / Directory Sync |
| Argon2id (`@node-rs/argon2`) | Hashing in-house API keys                          |

**Why Clerk:** Multi-tenant orgs are first-class, beautiful pre-built UI, well-typed React hooks, and the per-MAU price is competitive. We pair it with WorkOS only on the Enterprise plan to offer SAML/SCIM without rebuilding Clerk's UI.

**Alternatives considered:**

| Option                 | Why not                                           |
| ---------------------- | ------------------------------------------------- |
| Auth.js (NextAuth)     | More DIY; orgs/RBAC require building from scratch |
| Supabase Auth          | Tied to Supabase                                  |
| Auth0                  | More expensive, slower to ship                    |
| Better Auth            | Promising self-host but pre-1.0                   |
| Clerk only (no WorkOS) | Enterprise SAML/SCIM gaps                         |

---

## 8. AI Stack — Gemini-first

### LLMs (Google Gemini 2.5 family via `@google/genai`)

| Model                    | Role                                                                              |
| ------------------------ | --------------------------------------------------------------------------------- |
| `gemini-2.5-pro`         | Canonical first pass, decisions, deep cross-meeting analysis (thinking budget on) |
| `gemini-2.5-flash`       | Workhorse: follow-up summarization, RAG synthesis, action-item extraction         |
| `gemini-2.5-flash-lite`  | Cheap classification, owner resolution, intent detection                          |
| `gemini-2.5-flash-image` | Infographic / decision-map image generation                                       |
| `gemini-2.5-flash-tts`   | Audio summary playback                                                            |
| `gemini-2.5-flash-live`  | Live API for future in-meeting assistant                                          |

All access is server-side via `GEMINI_API_KEY`; the key is never shipped to the browser. The SDK is wrapped inside `packages/ai` so we can swap providers per-route.

### Embeddings

- **`gemini-embedding-001`** at **1536 dims** (Matryoshka — truncated from 3072 native).
- Task types: `RETRIEVAL_DOCUMENT` for chunks, `RETRIEVAL_QUERY` for chat queries.
- Stored in `pgvector` with HNSW (m=16, ef_construction=64). HNSW chosen over IVFFlat for query latency at our scale.

### Reranking

- **Cohere Rerank 3.5** default for top-N rerank after vector + lexical hybrid retrieval.
- **Voyage rerank-2** kept as a swap-in alternative behind the same interface.
- Reranking is the single biggest quality lever for RAG; the per-1k cost is trivial vs the LLM call.

### Why Gemini (and not OpenAI / Anthropic)

| Capability we need                       | Gemini 2.5          | OpenAI                          | Anthropic                |
| ---------------------------------------- | ------------------- | ------------------------------- | ------------------------ |
| Native video input (MP4 directly)        | Yes                 | No (frames only)                | No                       |
| Native audio input                       | Yes                 | Yes (Whisper-class)             | No (text only)           |
| 1M context window                        | Yes (Pro)           | 128k–200k                       | 200k–1M (some models)    |
| Context caching (cheap repeat reads)     | Yes, explicit API   | Limited                         | Limited (prompt caching) |
| Live multimodal API (in-meeting copilot) | Yes (Live)          | Realtime API                    | No                       |
| Image generation in same SDK             | Yes (`flash-image`) | Separate (DALL-E / gpt-image-1) | No                       |
| TTS in same SDK                          | Yes (`flash-tts`)   | Separate                        | No                       |
| Batch API discount (~50%)                | Yes                 | Yes                             | No                       |
| Structured output (JSON schema)          | Yes                 | Yes                             | Yes                      |
| Code execution tool                      | Yes (built-in)      | Yes (Code Interpreter)          | No                       |
| Single vendor billing                    | Yes                 | No                              | No                       |

**Bottom line:** Gemini is the only stack where video + audio + text + image gen + TTS + Live API + embeddings + batch all live in **one SDK with one bill**. For a meeting platform that is processing video, this is decisive.

**Trade-offs:** Vendor lock-in. We mitigate by:

- Wrapping every model call in `packages/ai/providers/*` with a common `LLMProvider` interface.
- Keeping a smoke-test path with one OpenAI and one Anthropic model behind feature flags.

### STT and Diarization

| Service                         | Role                                           |
| ------------------------------- | ---------------------------------------------- |
| Deepgram Nova-3                 | Default STT + diarization (fast, ~$0.0043/min) |
| AssemblyAI Universal-2          | Accuracy fallback; built-in PII redaction      |
| PyAnnoteAI Precision-2 (hosted) | Optional upgrade for 4+ speaker panels         |

All STT providers sit behind `packages/stt/Provider` interface. Routing is decided per-meeting: large/panel/all-hands meetings auto-route to Universal-2 + Precision-2; standard meetings use Deepgram.

---

## 9. Background Jobs, Email, Payments

### Trigger.dev v3

Covered above. Used for: ingest pipeline (STT, diarization, chunking, embeddings, summarization), nightly cross-meeting changelog jobs, scheduled digest emails, webhook retries.

### Email and Notifications

| Tool                     | Role                                                |
| ------------------------ | --------------------------------------------------- |
| Resend                   | Transactional email (signup, digest, share invites) |
| React Email              | Compose email as React components                   |
| Slack Web API            | Org notifications, share to channel                 |
| Discord / Teams webhooks | Generic webhook system                              |

### Stripe for Payments

- Subscriptions (`Starter`, `Team`, `Business`, `Enterprise`).
- Usage-based metering for **processing minutes** beyond plan quota.
- Stripe webhooks handled via Trigger.dev to get retries and idempotency for free.

---

## 10. Observability

| Tool                    | Role                                               |
| ----------------------- | -------------------------------------------------- |
| OpenTelemetry SDK       | Standard traces/metrics, browser + server          |
| Sentry                  | Errors + performance, alerts to Slack              |
| Highlight.io (optional) | Session replay tied to errors                      |
| Langfuse                | LLM tracing: prompts, tokens, latency, cost, evals |
| Better Stack or Axiom   | Structured logs (we will pick one in staging)      |
| Vercel Analytics        | Web Vitals, no-cookie RUM                          |

Langfuse is mandatory — without LLM-specific traces we cannot debug RAG quality regressions. Every Gemini call records: model, prompt template ID, token in/out, cost, latency, retrieval set used.

---

## 11. Feature Flags and Product Analytics

We use **PostHog** for product analytics (funnels, retention, replays) and **Vercel Flags SDK** for runtime feature flags evaluated at the edge.

**Why split:** PostHog feature flags are great but evaluating them on a Vercel edge route adds latency vs Vercel's own flags. Vercel Flags integrates with the Vercel Toolbar so PMs can override flags in preview deployments. We accept the small operational cost of running both.

If we ever need to consolidate, PostHog can swallow both responsibilities; that is a documented exit path.

---

## 12. Security

| Tool                          | Role                                                  |
| ----------------------------- | ----------------------------------------------------- |
| Upstash Redis                 | Sliding-window rate limiting via `@upstash/ratelimit` |
| Snyk + Dependabot             | SCA, daily PR for vulnerable deps                     |
| GitHub Advanced Security      | Secret scanning on push                               |
| Argon2id                      | Hashing API keys, recovery codes                      |
| `helmet`-equivalent headers   | CSP, HSTS, X-Frame-Options on every response          |
| Row-Level Security (Postgres) | Tenant isolation by `org_id`                          |

We do not roll our own crypto; signing/verification is via `jose` for JWTs and `@node-rs/argon2` for password-equivalent secrets.

---

## 13. Lint, Format, Test

| Tool              | Version           | Role                             |
| ----------------- | ----------------- | -------------------------------- |
| ESLint            | 9.x (flat config) | Linting                          |
| typescript-eslint | latest            | TS-aware rules                   |
| Prettier          | 3.x               | Formatting                       |
| Vitest            | 2.x               | Unit + integration tests         |
| Playwright        | 1.49+             | E2E browser tests                |
| Lefthook          | 1.x               | Git hooks (faster than husky)    |
| Commitlint        | 19.x              | Conventional Commits enforcement |
| Changesets        | 2.x               | Versioning across the monorepo   |

We run a separate **eval suite** with Vitest + Langfuse datasets: a golden set of 50 meetings with expected summaries, decisions, and action items. CI fails if eval scores drop more than 2% on key metrics.

---

## 14. CI/CD and Local Dev

### CI/CD

| Stage                                  | Tool                                             |
| -------------------------------------- | ------------------------------------------------ |
| Lint / typecheck / test                | GitHub Actions (matrix on Node 22)               |
| Eval suite                             | GitHub Actions on PR, gated on label `run-evals` |
| Web deploy                             | Vercel (preview per branch, prod on `main`)      |
| DB                                     | Neon branch per PR, deleted on merge             |
| Jobs                                   | Trigger.dev deploy on merge to `main`            |
| Container images (self-host customers) | GitHub Container Registry                        |

### Local Dev

- `pnpm install`
- `pnpm dev` (Turborepo runs Next.js, Trigger.dev dev server, and DB push)
- Docker Compose for local Postgres + Redis if dev prefers offline; default is a personal Neon dev branch.
- `.env.local` is validated at build time by `@t3-oss/env-nextjs` (Zod schema) — missing or wrong-typed env vars fail the build.

---

## 15. Cost Notes

Rough monthly cost projections at three scales. Numbers are order-of-magnitude — real costs will move with model pricing.

### Solo (1 org, 50 meetings/month, ~30 min each)

| Service                                             | Cost        |
| --------------------------------------------------- | ----------- |
| Vercel Pro                                          | $20         |
| Neon (Launch)                                       | $19         |
| R2 storage (~50 GB)                                 | $1          |
| Clerk (Free / Hobby)                                | $0          |
| Gemini API (~25 hr audio, ~1M tokens summarization) | $15         |
| Deepgram Nova-3 (25 hr)                             | $6          |
| Cohere Rerank (~2k queries)                         | $4          |
| Trigger.dev (Hobby)                                 | $0          |
| Sentry / Langfuse / PostHog (free tiers)            | $0          |
| Resend (Hobby)                                      | $0          |
| Stripe (per-tx)                                     | ~$1         |
| **Total**                                           | **~$66/mo** |

### Team (10 orgs, 500 meetings/month)

| Service                    | Cost          |
| -------------------------- | ------------- |
| Vercel Pro + bandwidth     | $60           |
| Neon Scale                 | $69           |
| R2 (~500 GB + egress free) | $8            |
| Clerk Pro                  | $25 + per-MAU |
| Gemini API (with caching)  | ~$200         |
| Deepgram                   | ~$60          |
| Cohere Rerank              | ~$30          |
| Trigger.dev Pro            | $50           |
| Sentry Team                | $26           |
| Langfuse Pro               | $59           |
| PostHog                    | $50           |
| Resend Pro                 | $20           |
| **Total**                  | **~$650/mo**  |

### Business (100 orgs, 10,000 meetings/month)

| Service                                      | Cost            |
| -------------------------------------------- | --------------- |
| Vercel Enterprise (commit)                   | ~$1,500         |
| Neon Business                                | ~$700           |
| R2 (~10 TB)                                  | $150            |
| Clerk Business + WorkOS                      | $1,000+         |
| Gemini API (caching + batch on offline jobs) | ~$3,500         |
| Deepgram volume                              | ~$1,000         |
| Cohere Rerank                                | ~$400           |
| Trigger.dev Enterprise                       | ~$1,000         |
| Observability stack                          | ~$500           |
| Resend Scale                                 | ~$100           |
| **Total**                                    | **~$10,000/mo** |

### Big cost levers (in priority order)

1. **Context caching** on Gemini: a cached 30-minute meeting transcript costs ~25% of the uncached price for follow-up RAG queries. Mandatory.
2. **Model routing**: `flash-lite` for classification and owner resolution, `flash` for synthesis, `pro` only for canonical pass and deep analysis. Saves 60-80% vs all-Pro.
3. **Batch API** for offline jobs (changelog generation, weekly digests). Half price.
4. **STT routing**: Deepgram default, premium STT only when needed.
5. **Embedding dim reduction**: Matryoshka 1536 (vs 3072) halves vector storage and search cost.

---

## 16. Versioning and Upgrade Policy

| Cadence           | Action                                                                                             |
| ----------------- | -------------------------------------------------------------------------------------------------- |
| Daily             | Renovate opens PRs for patch + minor updates; auto-merge if CI green and not in `major-watch` list |
| Weekly            | Dependabot opens security PRs (separate from Renovate to catch CVE alerts)                         |
| Monthly           | Manual review of all minor updates merged; bump pnpm-lock baseline                                 |
| Quarterly         | Major version audit — Next.js, React, Tailwind, TypeScript, Trigger.dev, Drizzle                   |
| Per model release | Run golden eval set against the new Gemini snapshot; promote only if eval scores hold              |

**Pinning policy:** All deps use exact versions (`"next": "15.0.3"` not `"^15.0.3"`) so Renovate is the only path to upgrades.

---

## 17. License Audit

| Dependency                                                                      | License                                                              | Concerns                                              |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------- |
| Node.js, TypeScript, React, Next.js, Tailwind, Vitest, Playwright, Drizzle, Zod | MIT or Apache 2.0                                                    | None                                                  |
| Radix Primitives, shadcn/ui, Lucide                                             | MIT                                                                  | None                                                  |
| Framer Motion                                                                   | MIT                                                                  | None                                                  |
| TanStack Query, Zustand                                                         | MIT                                                                  | None                                                  |
| Recharts                                                                        | MIT                                                                  | None                                                  |
| Visx                                                                            | MIT                                                                  | None                                                  |
| Postgres                                                                        | PostgreSQL License (BSD-style)                                       | None                                                  |
| pgvector                                                                        | PostgreSQL License                                                   | None                                                  |
| **Trigger.dev (self-host)**                                                     | **Apache 2.0 core; commercial restriction on resale-as-service**     | We do not resell Trigger.dev as a service — compliant |
| Clerk SDK                                                                       | MIT                                                                  | Service is commercial SaaS                            |
| Vercel AI SDK                                                                   | Apache 2.0                                                           | None                                                  |
| Langfuse SDK                                                                    | MIT; server is MIT but **paid features behind commercial license**   | We use cloud — compliant                              |
| PostHog                                                                         | MIT (server), with **enterprise edition under commercial license**   | Cloud user — compliant                                |
| Highlight.io                                                                    | Apache 2.0                                                           | None                                                  |
| Sentry SDK                                                                      | MIT; **server is FSL (Functional Source License, source-available)** | We use cloud — compliant                              |
| Resend, Cohere, Deepgram, AssemblyAI, PyAnnoteAI, Stripe, Neon, Cloudflare R2   | Commercial SaaS                                                      | Standard ToS                                          |
| Argon2 (`@node-rs/argon2`)                                                      | MIT                                                                  | None                                                  |

**Flags:**

- **Sentry (FSL):** Source-available, but we are a SaaS customer so the license never binds us. If we ever self-host, FSL converts to Apache 2.0 after two years.
- **Trigger.dev self-host:** Apache 2.0 core, but the "no compete" terms in their docs forbid offering Trigger.dev itself as a competing service — irrelevant to us.
- **PostHog and Langfuse:** EE features (some advanced session-replay filters, multi-region) under commercial license; we are on cloud so no conflict.

No GPL, AGPL, or SSPL dependencies enter our runtime. Any new dep with such a license must be approved in code review.

---

## 18. Related Documents

This document is part of the InsightLoop spec set. See siblings for adjacent decisions:

- [FEATURES.md](./FEATURES.md) — Product feature inventory.
- [PRODUCT_DOC.md](./PRODUCT_DOC.md) — Vision, personas, GTM.
- [DESIGN.md](./DESIGN.md) — Design system, tokens, IA.
- [FOLDER_STRUCTURE.md](./FOLDER_STRUCTURE.md) — Monorepo layout and package boundaries.
- [GEMINI_INTEGRATION.md](./GEMINI_INTEGRATION.md) — Deep dive on the AI layer covered briefly here.
- [CODING_STANDARDS.md](./CODING_STANDARDS.md) — Lint rules, naming, testing conventions.
