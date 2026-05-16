# InsightLoop — Folder Structure

This document is the canonical map of the InsightLoop monorepo. It explains where every kind of code lives, why it lives there, and how to decide where new code should go. Use it as the first reference before adding a new feature, package, or migration.

InsightLoop is a multi-tenant AI meeting intelligence platform built on Next.js 15 (App Router), pnpm workspaces, Turborepo, Neon Postgres with pgvector, Drizzle ORM, Cloudflare R2, Clerk + WorkOS, Deepgram, Google Gemini (`@google/genai`), and Trigger.dev. Tests use Vitest and Playwright. The layout below reflects those choices and the multi-tenant boundary they imply.

---

## 1. Top-Level Overview

```
insightloop/
├─ apps/         # Deployable applications (web, docs)
├─ packages/     # Reusable libraries shared across apps and jobs
├─ infra/        # Migrations, ops scripts, optional IaC
├─ docs/         # Product, design, and engineering documentation
├─ .github/      # CI/CD workflows
├─ .changeset/   # Versioning + release notes for packages
└─ <root config> # pnpm, turbo, tsconfig, lint, format, hooks
```

| Top-level dir        | Purpose                                                          | Deployable?       |
| -------------------- | ---------------------------------------------------------------- | ----------------- |
| `apps/web`           | Next.js 15 customer-facing app (App Router, RSC, Server Actions) | Yes (Vercel)      |
| `apps/docs`          | Optional MDX docs site (public reference)                        | Yes               |
| `packages/db`        | Drizzle schema, migrations runner, typed queries, RLS policies   | No (library)      |
| `packages/ai`        | Gemini client, prompts, structured-output schemas, RAG, tools    | No                |
| `packages/stt`       | Deepgram + AssemblyAI adapters behind a common interface         | No                |
| `packages/jobs`      | Trigger.dev tasks (long-running pipeline)                        | Yes (Trigger.dev) |
| `packages/ui`        | shadcn/ui primitives and design system                           | No                |
| `packages/config`    | Shared eslint, tsconfig, tailwind preset                         | No                |
| `packages/schemas`   | Zod domain schemas reused across apps + jobs                     | No                |
| `packages/events`    | Domain events, outbox, dispatcher                                | No                |
| `packages/analytics` | Telemetry helpers (OTEL, PostHog wrappers)                       | No                |
| `packages/testing`   | Vitest helpers, fixtures, golden eval dataset                    | No                |
| `infra/migrations`   | SQL migrations (Drizzle output)                                  | n/a               |
| `infra/scripts`      | Ops scripts (backfill, evals, seed)                              | n/a               |
| `infra/terraform`    | Optional IaC for R2 buckets, queues, DNS                         | n/a               |
| `docs/`              | This folder. Long-form engineering + product docs                | n/a               |
| `.github/`           | CI: lint, typecheck, test, evals, deploy                         | n/a               |

The boundary rule is simple: **`apps/` consume `packages/`. `packages/` never import from `apps/`.**

---

## 2. Monorepo Layout (pnpm + Turborepo)

```
insightloop/
├─ apps/
│  ├─ web/                  # Next.js 15 app (App Router)
│  └─ docs/                 # Optional MDX docs site
├─ packages/
│  ├─ db/                   # Drizzle schema, migrations, queries
│  ├─ ai/                   # Gemini client, prompts, schemas, RAG
│  ├─ stt/                  # Deepgram + AssemblyAI adapters
│  ├─ jobs/                 # Trigger.dev tasks
│  ├─ ui/                   # Shared shadcn/ui + design system
│  ├─ config/               # Shared eslint, tsconfig, tailwind preset
│  ├─ schemas/              # Zod schemas (action items, decisions, etc.)
│  ├─ events/               # Domain events + outbox
│  ├─ analytics/            # Telemetry helpers
│  └─ testing/              # Test utilities, fixtures, golden dataset
├─ infra/
│  ├─ migrations/           # SQL migrations (Drizzle output)
│  ├─ scripts/              # Ops scripts (backfill, evals, seed)
│  └─ terraform/            # Optional IaC for R2 buckets, queues
├─ docs/                    # this folder (FEATURES.md, DESIGN.md, etc.)
├─ .github/
│  └─ workflows/            # CI: lint, typecheck, test, evals, deploy
├─ .changeset/              # Version management
├─ pnpm-workspace.yaml
├─ turbo.json
├─ tsconfig.base.json
├─ package.json
└─ README.md
```

Turborepo orchestrates `build`, `lint`, `typecheck`, `test`, and `evals` pipelines with caching keyed by inputs. pnpm workspaces give us a single lockfile and hoisted dev dependencies.

---

## 3. `apps/web` — Next.js 15 App Router

This is the main customer-facing app. It uses the App Router with route groups to separate marketing, auth, and authenticated app surfaces.

```
apps/web/
├─ app/
│  ├─ (marketing)/                        # Public marketing routes
│  │  ├─ page.tsx                         # Landing
│  │  ├─ pricing/page.tsx                 # Pricing tiers
│  │  └─ blog/[slug]/page.tsx             # MDX blog (or CMS)
│  ├─ (auth)/
│  │  ├─ sign-in/[[...rest]]/page.tsx     # Clerk catchall sign-in
│  │  └─ sign-up/[[...rest]]/page.tsx     # Clerk catchall sign-up
│  ├─ (app)/                              # Authenticated app
│  │  ├─ layout.tsx                       # OrgGuard + Sidebar shell
│  │  ├─ page.tsx                         # Org inbox (default landing)
│  │  ├─ meetings/
│  │  │  ├─ page.tsx                      # Meetings list
│  │  │  ├─ new/page.tsx                  # Upload + import
│  │  │  └─ [meetingId]/
│  │  │     ├─ layout.tsx                 # Meeting shell + tab nav
│  │  │     ├─ page.tsx                   # Summary tab (default)
│  │  │     ├─ transcript/page.tsx        # Synced transcript + player
│  │  │     ├─ action-items/page.tsx      # AI-extracted action items
│  │  │     ├─ decisions/page.tsx         # AI-extracted decisions
│  │  │     ├─ changes/page.tsx           # Change diff vs prior meetings
│  │  │     └─ chat/page.tsx              # RAG chat scoped to meeting
│  │  ├─ action-items/page.tsx            # Cross-meeting action board
│  │  ├─ decisions/page.tsx               # Org-wide decisions log
│  │  ├─ changes/page.tsx                 # Org-wide change timeline
│  │  ├─ search/page.tsx                  # Hybrid search UI
│  │  ├─ chat/page.tsx                    # Global RAG chat
│  │  └─ settings/
│  │     ├─ org/page.tsx                  # Org profile + branding
│  │     ├─ members/page.tsx              # Invites, roles
│  │     ├─ integrations/page.tsx         # Slack, Jira, Linear, Notion
│  │     ├─ api-keys/page.tsx             # Personal access tokens
│  │     ├─ webhooks/page.tsx             # Outbound webhooks
│  │     └─ billing/page.tsx              # Stripe customer portal
│  ├─ api/
│  │  ├─ v1/
│  │  │  ├─ meetings/route.ts             # POST create / GET list
│  │  │  ├─ meetings/[id]/route.ts        # GET / PATCH / DELETE
│  │  │  ├─ meetings/[id]/segments/route.ts # Transcript segments
│  │  │  ├─ chat/messages/route.ts        # SSE streaming chat
│  │  │  ├─ search/route.ts               # Hybrid search endpoint
│  │  │  └─ webhooks/route.ts             # Outbound webhook config
│  │  ├─ webhooks/
│  │  │  ├─ clerk/route.ts                # User/org sync
│  │  │  ├─ deepgram/route.ts             # STT callback
│  │  │  └─ stripe/route.ts               # Billing events
│  │  └─ trpc/[trpc]/route.ts             # Optional internal tRPC
│  ├─ actions/                            # Server Actions (mutations)
│  │  ├─ meetings.ts                      # createMeeting, deleteMeeting
│  │  ├─ action-items.ts                  # toggleComplete, assignOwner
│  │  ├─ decisions.ts                     # editDecision, linkSource
│  │  ├─ org.ts                           # inviteMember, updateOrg
│  │  └─ chat.ts                          # createThread, postMessage
│  ├─ globals.css                         # Tailwind layers + tokens
│  ├─ layout.tsx                          # Root HTML, providers, fonts
│  └─ not-found.tsx                       # 404 page
├─ components/
│  ├─ ui/                                 # shadcn/ui primitives (button, dialog)
│  ├─ meeting/
│  │  ├─ MeetingPlayer.tsx                # Audio/video player w/ timeline
│  │  ├─ TranscriptViewer.tsx             # Word-synced transcript
│  │  ├─ HighlightStrip.tsx               # AI-generated chapter markers
│  │  ├─ ActionItemList.tsx               # Render + inline edit
│  │  ├─ DecisionCard.tsx                 # Decision w/ citations
│  │  └─ ChangeDiff.tsx                   # Cross-meeting diff renderer
│  ├─ chat/
│  │  ├─ ChatWindow.tsx                   # Streaming chat shell
│  │  ├─ ChatMessage.tsx                  # Message bubble + citations
│  │  └─ CitationPopover.tsx              # Click-through to source
│  ├─ charts/
│  │  ├─ ProgressTimeline.tsx             # Action item velocity
│  │  ├─ SpeakerBars.tsx                  # Talk-time per speaker
│  │  ├─ TopicTrend.tsx                   # Topic frequency over time
│  │  └─ ActionCompletion.tsx             # Burn-down style
│  └─ upload/
│     ├─ Dropzone.tsx                     # Drag-and-drop upload
│     └─ UploadProgress.tsx               # Multipart upload progress
├─ hooks/
│  ├─ useMeeting.ts                       # Subscribe to meeting state
│  ├─ useStreamingChat.ts                 # SSE chat client hook
│  └─ usePlayerSync.ts                    # Player <-> transcript sync
├─ lib/
│  ├─ auth.ts                             # Clerk helpers + tenant guard
│  ├─ tenant.ts                           # getOrgId() + assertOrg(ctx, id)
│  ├─ db.ts                               # Drizzle client init for the app
│  ├─ r2.ts                               # R2 signed URLs
│  ├─ rate-limit.ts                       # Upstash ratelimit wrappers
│  ├─ logger.ts                           # Pino + request context
│  ├─ errors.ts                           # Problem details + AppError class
│  ├─ env.ts                              # @t3-oss/env-nextjs zod-validated env
│  └─ feature-flags.ts                    # Statsig/PostHog flag wrapper
├─ middleware.ts                          # Clerk + locale + rate limit
├─ next.config.mjs                        # Next config (transpilePackages, etc.)
├─ tailwind.config.ts                     # Extends @insightloop/config preset
├─ tsconfig.json                          # Extends tsconfig.base.json
└─ package.json
```

Key conventions inside `apps/web`:

- **Route groups** (parenthesized segments) split marketing, auth, and authenticated app without affecting URLs.
- **`actions/`** holds Server Actions only. They are thin: validate input, check tenancy, call a query in `packages/db` or enqueue a job in `packages/jobs`.
- **`lib/env.ts`** is the only place that reads `process.env`. Everywhere else imports the typed `env` object.
- **`lib/tenant.ts`** is required at the top of every Server Action and `api/v1/*` handler.

---

## 4. `packages/ai` — Gemini Integration

Everything Gemini-related lives here so prompts, schemas, and model decisions stay versioned together.

```
packages/ai/
├─ src/
│  ├─ client.ts                       # geminiClient: retry, backoff, fallback
│  ├─ models.ts                       # Model IDs + per-task config (temperature, topK)
│  ├─ cache.ts                        # Explicit context cache management
│  ├─ safety.ts                       # Safety settings per org tier
│  ├─ schemas/                        # Zod -> JSON schema for structured output
│  │  ├─ summary.ts                   # Meeting summary schema
│  │  ├─ actionItem.ts                # {owner, due, text, confidence}
│  │  ├─ decision.ts                  # {statement, rationale, citations}
│  │  ├─ highlight.ts                 # Chapter/highlight schema
│  │  ├─ topic.ts                     # Topic taxonomy
│  │  └─ change.ts                    # Cross-meeting change schema
│  ├─ prompts/
│  │  ├─ system.ts                    # Shared system preamble
│  │  ├─ summarize.ts                 # Long-context summarization
│  │  ├─ extract-action-items.ts      # Structured extraction
│  │  ├─ extract-decisions.ts         # Structured extraction
│  │  ├─ detect-changes.ts            # Diff vs. prior meetings
│  │  ├─ chat-rag.ts                  # Cited chat prompt
│  │  └─ judge.ts                     # LLM-as-judge eval prompts
│  ├─ rag/
│  │  ├─ chunker.ts                   # Speaker-aware chunking
│  │  ├─ embedder.ts                  # text-embedding wrapper + batching
│  │  ├─ retrieve.ts                  # Hybrid BM25 + vector
│  │  ├─ rerank.ts                    # Cohere/Voyage rerank
│  │  └─ fuse.ts                      # Reciprocal Rank Fusion
│  ├─ tools/                          # Function calling tools (Gemini tool use)
│  │  ├─ createJiraTicket.ts          # Tool schema + handler
│  │  ├─ notifySlack.ts
│  │  ├─ scheduleFollowup.ts
│  │  └─ searchPriorMeetings.ts
│  ├─ live/                           # Gemini Live API wrapper
│  │  └─ session.ts                   # Realtime audio session manager
│  ├─ image/                          # Nano Banana infographic generation
│  ├─ tts/                            # gemini-2.5-flash-tts wrapper
│  ├─ batch/                          # Batch API wrappers for offline jobs
│  └─ index.ts                        # Public exports
├─ package.json
└─ tsconfig.json
```

`packages/ai` exposes pure functions; it never reads the DB or writes to R2 directly. Callers in `packages/jobs` or `apps/web/actions` handle I/O.

---

## 5. `packages/db` — Drizzle + Neon

```
packages/db/
├─ src/
│  ├─ schema/
│  │  ├─ org.ts                       # orgs, memberships, roles
│  │  ├─ user.ts                      # users (mirrored from Clerk)
│  │  ├─ meeting.ts                   # meetings, sources, participants
│  │  ├─ transcript.ts                # transcript_segments (with timing)
│  │  ├─ summary.ts                   # summaries + versions
│  │  ├─ actionItem.ts                # action_items (FK to meeting)
│  │  ├─ decision.ts                  # decisions (with citations)
│  │  ├─ change.ts                    # change_events
│  │  ├─ embedding.ts                 # pgvector embeddings table
│  │  ├─ chat.ts                      # chat_threads, chat_messages
│  │  └─ index.ts                     # Barrel re-export
│  ├─ client.ts                       # Drizzle + Neon HTTP/serverless
│  ├─ queries/
│  │  ├─ meetings.ts                  # getMeeting, listMeetings (org-scoped)
│  │  ├─ search.ts                    # Hybrid search query
│  │  └─ chat.ts                      # Thread/message queries
│  ├─ rls/                            # SQL RLS policies (idempotent)
│  └─ types.ts                        # Re-exported inferred types
├─ drizzle.config.ts                  # Points at infra/migrations
├─ package.json
└─ tsconfig.json
```

All tables include `org_id uuid not null` and an RLS policy. Queries in `queries/` accept an `orgId` and validate it.

---

## 6. `packages/jobs` — Trigger.dev

```
packages/jobs/
├─ src/
│  ├─ trigger.ts                      # Trigger.dev client init
│  ├─ tasks/
│  │  ├─ process-meeting.ts           # Orchestrator (fan-out + fan-in)
│  │  ├─ transcribe.ts                # Deepgram primary, AssemblyAI fallback
│  │  ├─ diarize-merge.ts             # Merge speaker labels + word timings
│  │  ├─ chunk-and-embed.ts           # Calls packages/ai/rag
│  │  ├─ extract-insights.ts          # Gemini structured output
│  │  ├─ detect-changes.ts            # Cross-meeting diff
│  │  ├─ generate-infographic.ts      # Nano Banana
│  │  ├─ generate-audio-summary.ts    # TTS recap
│  │  └─ dispatch-webhooks.ts         # Outbox -> external webhooks
│  └─ index.ts
├─ trigger.config.ts                  # Project + env binding
└─ package.json
```

Tasks are idempotent on `(meetingId, version)`. The orchestrator emits domain events via `packages/events` after each step.

---

## 7. Other Packages

### `packages/stt`

```
packages/stt/
├─ src/
│  ├─ index.ts                # Public adapter interface
│  ├─ types.ts                # Common Transcript + Segment + Word types
│  ├─ deepgram.ts             # Deepgram adapter (primary)
│  ├─ assemblyai.ts           # AssemblyAI adapter (fallback)
│  ├─ normalize.ts            # Map provider output -> common Transcript
│  └─ webhook.ts              # Verify provider callback signatures
├─ package.json
└─ tsconfig.json
```

Adapters return the same `Transcript` shape so the rest of the system never branches on provider.

### `packages/schemas`

```
packages/schemas/
├─ src/
│  ├─ meeting.ts              # meetingSchema, MeetingInput, Meeting
│  ├─ actionItem.ts           # actionItemSchema, ActionItem
│  ├─ decision.ts
│  ├─ transcript.ts
│  ├─ chat.ts
│  ├─ webhook.ts              # Outbound webhook payloads
│  └─ index.ts
├─ package.json
└─ tsconfig.json
```

These are the contract schemas shared between `apps/web` (form validation, API routes), `packages/jobs` (task inputs), and `packages/ai` (LLM output shapes).

### `packages/ui`

```
packages/ui/
├─ src/
│  ├─ primitives/             # shadcn-generated components
│  │  ├─ button.tsx
│  │  ├─ dialog.tsx
│  │  ├─ dropdown-menu.tsx
│  │  └─ ...
│  ├─ tokens/                 # Design tokens (CSS vars, color, spacing)
│  ├─ icons/                  # Lucide re-exports + custom SVGs
│  ├─ hooks/                  # Reusable headless hooks (useCopy, useTheme)
│  └─ index.ts
├─ tailwind.preset.ts         # Tailwind preset consumed by apps/web
├─ package.json
└─ tsconfig.json
```

UI primitives are stateless and tenant-agnostic. Any component that needs an `orgId` belongs in `apps/web/components/*` instead.

### `packages/config`

```
packages/config/
├─ eslint/
│  ├─ base.cjs                # Shared base rules
│  ├─ next.cjs                # Next.js overrides
│  └─ node.cjs                # Node/jobs overrides
├─ tsconfig/
│  ├─ base.json
│  ├─ next.json
│  └─ node.json
├─ tailwind/
│  └─ preset.ts               # Re-exported from packages/ui
└─ package.json
```

### `packages/events`

```
packages/events/
├─ src/
│  ├─ types.ts                # DomainEvent discriminated union
│  ├─ emitter.ts              # Type-safe emitter (writes to outbox)
│  ├─ outbox.ts               # Outbox pattern over Postgres
│  ├─ dispatcher.ts           # Polls outbox -> jobs/webhooks
│  └─ index.ts
├─ package.json
└─ tsconfig.json
```

Events: `MeetingUploaded`, `TranscriptReady`, `InsightsExtracted`, `ChangesDetected`, `WebhookDispatched`.

### `packages/analytics`

```
packages/analytics/
├─ src/
│  ├─ otel.ts                 # OpenTelemetry init (Node + Edge)
│  ├─ posthog.ts              # Server + client PostHog wrappers
│  ├─ metrics.ts              # Counters, histograms (LLM tokens, STT minutes)
│  ├─ events.ts               # Typed analytics event names
│  └─ index.ts
├─ package.json
└─ tsconfig.json
```

### `packages/testing`

```
packages/testing/
├─ src/
│  ├─ db.ts                   # Spin up ephemeral Neon branch + seed
│  ├─ clerk.ts                # Mock Clerk session helpers
│  ├─ msw/                    # MSW handlers (Gemini, Deepgram, Stripe)
│  ├─ fixtures/               # JSON fixtures: meetings, transcripts
│  ├─ golden/                 # Golden eval dataset for AI regression
│  │  ├─ summaries/
│  │  ├─ action-items/
│  │  └─ decisions/
│  ├─ factories.ts            # Test object factories (orgs, meetings)
│  └─ index.ts
├─ package.json
└─ tsconfig.json
```

---

## 8. Naming Conventions

- **Files**: kebab-case for non-React (`get-meeting.ts`), PascalCase for React components (`MeetingPlayer.tsx`).
- **Hooks**: `useThing.ts` (camelCase, prefix `use`).
- **Server actions**: verbs (`createMeeting`, `updateActionItem`, `deleteDecision`).
- **Tests**: colocated `*.test.ts` for unit + integration; `*.spec.ts` for end-to-end in `apps/web/e2e/`.
- **Routes**: lowercase with hyphens (`/action-items`, `/api/v1/meetings`).
- **DB tables**: snake_case plural (`action_items`, `transcript_segments`).
- **Zod schemas**: `thingSchema`; inferred types: `Thing` (`export type Thing = z.infer<typeof thingSchema>`).
- **Env vars**: SCREAMING_SNAKE (`GEMINI_API_KEY`, `R2_BUCKET_NAME`).
- **Branches**: `feat/`, `fix/`, `chore/`, `docs/`, `refactor/`, `perf/`, `test/`.
- **Commits**: Conventional Commits enforced by commitlint (`feat:`, `fix:`, etc.).
- **Changesets**: every PR that changes a published package adds a changeset.

---

## 9. Import Paths

TypeScript path aliases are declared in `tsconfig.base.json` and mirrored in `next.config.mjs` (`transpilePackages`).

| Alias        | Resolves to              | Use for                                |
| ------------ | ------------------------ | -------------------------------------- |
| `@/*`        | `apps/web/*`             | Anything inside the web app            |
| `@db/*`      | `packages/db/src/*`      | Drizzle schema, queries, client        |
| `@ai/*`      | `packages/ai/src/*`      | Gemini client, prompts, RAG            |
| `@ui/*`      | `packages/ui/src/*`      | UI primitives + tokens                 |
| `@schemas/*` | `packages/schemas/src/*` | Shared Zod schemas                     |
| `@jobs/*`    | `packages/jobs/src/*`    | Trigger.dev tasks                      |
| `@stt/*`     | `packages/stt/src/*`     | STT adapters                           |
| `@testing/*` | `packages/testing/src/*` | Test helpers, fixtures, golden dataset |

Rules:

- Never deep-import across packages — always use the alias root or the barrel (`@ai`, not `@ai/rag/internal/foo`).
- Apps may import any package alias. Packages may import other packages but **never** the `@/*` alias.

---

## 10. Configuration Files at Repo Root

| File                                  | Purpose                                                           |
| ------------------------------------- | ----------------------------------------------------------------- |
| `pnpm-workspace.yaml`                 | Declares `apps/*` and `packages/*` workspaces                     |
| `turbo.json`                          | Task pipelines (`build`, `lint`, `test`, `evals`), cache inputs   |
| `tsconfig.base.json`                  | Strict TS settings + path aliases inherited by every package      |
| `.eslintrc.cjs` or `eslint.config.js` | Root flat-config extending `@insightloop/config/eslint`           |
| `.prettierrc`                         | Prettier config (singleQuote, trailingComma: all, printWidth 100) |
| `.editorconfig`                       | Editor defaults (LF, UTF-8, 2-space)                              |
| `.gitignore`                          | Ignores `.turbo/`, `.next/`, `node_modules/`, `.env*`             |
| `.gitattributes`                      | LF line endings, binary handling for media fixtures               |
| `.nvmrc`                              | Pinned Node version (matches Vercel + Trigger.dev runtime)        |
| `lefthook.yml` or `.husky/`           | Git hooks: pre-commit lint-staged, commit-msg commitlint          |
| `commitlint.config.js`                | Conventional Commits enforcement                                  |
| `.changeset/config.json`              | Changeset release config (private vs. published packages)         |
| `vitest.config.ts`                    | Root Vitest config; projects per package                          |
| `playwright.config.ts`                | Playwright config for `apps/web/e2e/`                             |

---

## 11. What Goes WHERE — Quick Decision Flowchart

Use this when deciding where new code belongs:

```
Does the code...
├─ Render UI?
│  ├─ Tenant-aware (uses orgId, meeting data)?  -> apps/web/components/<domain>
│  └─ Generic primitive (button, dialog, icon)? -> packages/ui/src/primitives
├─ Call Gemini, embed, rerank, or define a prompt? -> packages/ai
├─ Call Deepgram or AssemblyAI?                   -> packages/stt
├─ Define a database table or query?              -> packages/db
├─ Define a shared validation schema?             -> packages/schemas
├─ Run for more than a few seconds, or fan out?   -> packages/jobs/src/tasks
├─ Emit or consume a domain event?                -> packages/events
├─ Mutate state from the UI (form submit, click)? -> apps/web/app/actions
├─ Serve an external HTTP/webhook caller?         -> apps/web/app/api
├─ Read or normalize env vars?                    -> apps/web/lib/env.ts
├─ Enforce tenancy?                               -> apps/web/lib/tenant.ts
├─ Generate signed URLs / talk to R2?             -> apps/web/lib/r2.ts (thin) + jobs (heavy)
├─ Track an analytics event or metric?            -> packages/analytics
└─ Test something?
   ├─ Unit/integration -> colocated *.test.ts
   ├─ E2E              -> apps/web/e2e/*.spec.ts
   └─ AI regression    -> packages/testing/golden + infra/scripts/evals
```

Quick examples:

- "Implement the action item extraction prompt." -> `packages/ai/src/prompts/extract-action-items.ts` + schema in `packages/ai/src/schemas/actionItem.ts`.
- "Add an endpoint to list a meeting's transcript segments." -> `apps/web/app/api/v1/meetings/[id]/segments/route.ts`, calling `@db/queries/meetings`.
- "Add a button to mark an action item as done." -> Button in `apps/web/components/meeting/ActionItemList.tsx`, Server Action in `apps/web/app/actions/action-items.ts`.
- "Add a nightly job to recompute embeddings." -> Task in `packages/jobs/src/tasks/`, triggered via cron config in `trigger.config.ts`.

---

## 12. Anti-Patterns

These are the recurring mistakes that break our boundaries. Treat them as PR-blockers.

- **Do not import from `apps/web` into any package.** Packages must be deployable as libraries; importing app code couples publish targets.
- **Do not put Gemini calls in route handlers or Server Actions.** Route handlers should enqueue a job or call a domain service in `packages/ai`. Long LLM calls in request handlers cause timeouts and break observability.
- **Do not read `process.env` outside `apps/web/lib/env.ts` (or the equivalent in jobs).** All env access goes through the Zod-validated `env` object so missing/misspelled vars fail at boot, not at request time.
- **Do not write raw SQL outside `packages/db/queries`.** Drizzle's type safety and our RLS audits depend on a single ingress point.
- **Do not bypass the tenant guard.** Every Server Action and authenticated route must call `assertOrg()` before touching the DB. RLS is a safety net, not a primary defense.
- **Do not import server-only modules into client components.** Mark server-only modules with `import "server-only"` and keep `'use client'` files free of Node APIs.
- **Do not deep-import across package boundaries.** Use the public barrel (`@ai`, `@db`) so we can refactor internals without breaking consumers.
- **Do not let prompts drift between code and docs.** Prompts live in `packages/ai/src/prompts/` and are referenced (not copy-pasted) from docs.
- **Do not add a third concept of "task."** We have Trigger.dev tasks (`packages/jobs`) and Server Actions (`apps/web/app/actions`). Anything else (in-process queues, ad-hoc setTimeouts) is forbidden.
- **Do not put tenant-aware components in `packages/ui`.** That package must remain a pure design system.

---

## Cross-References

- **FEATURES.md** — Feature catalog with user-facing capabilities and rollout state
- **PRODUCT_DOC.md** — Product narrative, personas, and JTBD
- **DESIGN.md** — Visual design system, layouts, and interaction patterns
- **TECH_STACK.md** — Detailed rationale for each technology choice
- **GEMINI_INTEGRATION.md** — Deep dive on prompts, schemas, caching, and evals
- **CODING_STANDARDS.md** — TypeScript, React, and testing standards
