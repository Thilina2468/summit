# InsightLoop Coding Standards

This document is the engineering standards bible for InsightLoop, an AI meeting intelligence platform built on TypeScript 5.7+, Node 22 LTS, Next.js 15 (App Router, React 19), Drizzle ORM on Neon Postgres, the `@google/genai` SDK, Trigger.dev, Vitest, Playwright, and a pnpm + Turborepo monorepo.

Anything ambiguous in a code review should be resolvable by pointing to a section here. If a rule below is wrong, fix the rule in a PR; do not silently deviate.

---

## 1. Principles

These twelve principles trump everything else. When two specific rules conflict, fall back to these.

1. **Type the boundary, infer the inside.** Public APIs (Server Actions, route handlers, exported package functions, schemas crossing package boundaries) get explicit input and output types. Internal locals lean on inference. Explicit types at boundaries make the call site self-documenting and prevent inference from silently widening when the implementation changes.

2. **No `any`. No `as` casts. No `// @ts-ignore`.** If you need an escape hatch, accept the value as `unknown` and parse it through Zod, or fix the type. These constructs hide bugs that the compiler would otherwise catch and they erode trust in every type signature downstream of them.

3. **Parse, don't validate.** All inputs that cross a trust boundary (HTTP, message queue, LLM output, env vars, third-party SDK responses) enter through a Zod `.parse()` and emerge as a typed value. Downstream code works with the parsed type and never re-checks; the parse is the single source of truth for shape.

4. **Server-only by default.** AI calls, database queries, secrets, and any code that depends on them include `import 'server-only'` at the top. Client components must never be able to import these modules, which protects credentials and prevents accidental bundle bloat.

5. **Tenant guard at every edge.** Every Server Action, Route Handler, and Trigger.dev task asserts that the current user belongs to the `orgId` they claim to act on. Row-level security on Postgres is defense-in-depth, not the primary check; missing a tenant guard is treated as a security incident.

6. **Cite or it didn't happen.** Anything an LLM emits in user-facing UI must carry a citation tuple (segment ID plus timestamp range). Uncited claims are invisible to users; visible uncited claims are bugs that ship hallucinations.

7. **Idempotency for every mutation that crosses a network.** Webhooks, Trigger.dev tasks, payment operations, and AI calls that write to durable state are keyed and safe to retry. Networks fail and retries happen; correctness must not depend on exactly-once delivery.

8. **No business logic in components.** Components render; logic lives in domain services or Server Actions. A component that conditionally fetches, computes, and dispatches is a component that cannot be unit tested or reused.

9. **Errors are values at the boundary.** Domain functions throw typed `AppError` subclasses. Boundaries (route handlers, Server Actions, jobs) catch them and convert to `{ ok, error }` shapes for clients or RFC 7807 Problem documents for HTTP. Errors are never silently swallowed.

10. **Observability is part of the feature.** New code paths emit structured logs, metrics, and traces, or they do not ship. If a bug happens in production and the only evidence is a stack trace, the feature was incomplete.

11. **Tests are the spec.** Anything non-trivial gets a failing test first. If you cannot describe the behavior in a test, you do not understand the behavior well enough to ship it.

12. **Small, reviewable PRs.** Five hundred lines of diff or fewer, one concern. Large PRs hide bugs because reviewers stop reading; small PRs ship faster, regress less, and revert cleaner.

---

## 2. TypeScript

The base `tsconfig.base.json` enables the strictest reasonable setting and every package extends it:

```jsonc
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "verbatimModuleSyntax": true,
    "moduleResolution": "bundler",
    "target": "ES2023",
    "skipLibCheck": true,
  },
}
```

Always use `import type` for type-only imports. With `verbatimModuleSyntax`, the compiler will emit an error if you forget; the rule exists because `import type` cannot be erased into a side-effect import at runtime, which keeps tree-shaking honest:

```ts
import type { ActionItem } from "@insightloop/schemas";
import { createActionItem } from "./action-items";
```

Prefer discriminated unions over TypeScript `enum`. Use Zod `z.enum` and infer the union:

```ts
export const MeetingStatusSchema = z.enum(["queued", "processing", "ready", "failed"]);
export type MeetingStatus = z.infer<typeof MeetingStatusSchema>;

type MeetingEvent =
  | { kind: "transcribed"; meetingId: MeetingId; durationMs: number }
  | { kind: "failed"; meetingId: MeetingId; cause: AppError };
```

Mark shared inputs `Readonly<T>` so callees cannot mutate inputs the caller still holds. This is especially important for objects passed across package boundaries.

Banned types: `Function`, `Object`, `{}`. They mean "anything" and erase the safety the rest of the system depends on. Use the specific callable signature, `Record<string, unknown>`, or `unknown` instead.

Brand IDs so a `MeetingId` cannot accidentally be assigned to an `OrgId`:

```ts
// packages/schemas/src/brand.ts
export type Brand<T, B extends string> = T & { readonly __brand: B };

export type MeetingId = Brand<string, "MeetingId">;
export type OrgId = Brand<string, "OrgId">;
export type UserId = Brand<string, "UserId">;

export const MeetingIdSchema = z.string().uuid().brand<"MeetingId">();
export const OrgIdSchema = z.string().uuid().brand<"OrgId">();
```

Brand checking is structural, costs nothing at runtime, and prevents an entire class of bug where a query is run with the wrong identifier.

---

## 3. React and Next.js

Server Components are the default. Add `'use client'` only when the component genuinely needs state, effects, refs, browser APIs, or third-party client libraries. Mark the smallest possible leaf; do not push `'use client'` up to a page or layout.

A correct boundary looks like this:

```tsx
// app/meetings/[id]/page.tsx  (Server Component)
import { Suspense } from "react";
import { getMeeting } from "@/server/meetings/queries";
import { TranscriptPlayer } from "./transcript-player";
import { CopyShareLinkButton } from "./copy-share-link-button";

export default async function MeetingPage({ params }: { params: { id: string } }) {
  const meeting = await getMeeting(params.id);
  return (
    <main>
      <h1>{meeting.title}</h1>
      <Suspense fallback={<TranscriptSkeleton />}>
        <TranscriptPlayer meetingId={meeting.id} />
      </Suspense>
      <CopyShareLinkButton url={meeting.shareUrl} />
    </main>
  );
}
```

Only `CopyShareLinkButton` is `'use client'` because it touches `navigator.clipboard`. `TranscriptPlayer` may be a Server Component that streams; if it needs scrubbing controls, only the controls become client.

Scope Suspense boundaries to the smallest awaiting fragment. Wrapping the whole page in one boundary defeats streaming.

Stream chat responses with the Vercel AI SDK `streamText` adapter; never buffer a token stream before sending. Use `next/dynamic` only for heavy client-only libraries (PDF renderers, charting). Do not use it as a substitute for code-splitting Server Components.

No props drilling beyond two levels. If you need three, lift to a context provider co-located with the route, or restructure the tree.

Form state uses `react-hook-form` with the Zod resolver and submits through a Server Action:

```tsx
"use client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CreateMeetingSchema, type CreateMeetingInput } from "@/schemas/meetings";
import { createMeeting } from "@/server/meetings/actions";

export function NewMeetingForm() {
  const form = useForm<CreateMeetingInput>({ resolver: zodResolver(CreateMeetingSchema) });
  return (
    <form
      action={async (fd) => {
        const result = await createMeeting(Object.fromEntries(fd) as CreateMeetingInput);
        if (!result.ok) form.setError("root", { message: result.error.message });
      }}
    >
      {/* fields */}
    </form>
  );
}
```

Every route segment has `loading.tsx` and `error.tsx`. Every page exports `generateMetadata` so titles, descriptions, and Open Graph tags are set; do not mutate `<head>` from client code.

---

## 4. Server Actions

Naming is verb-plus-noun: `createMeeting`, `updateActionItem`, `archiveSummary`. Avoid generic verbs like `handleSubmit` or `doIt`.

The shape of a Server Action is fixed:

```ts
// server/meetings/actions.ts
"use server";
import "server-only";

export async function createMeeting(input: unknown): Promise<ActionResult<Meeting>> {
  return withSpan("action.createMeeting", async () => {
    const parsed = CreateMeetingSchema.parse(input);
    const { orgId, userId } = await assertOrg();
    try {
      const meeting = await meetingService.create({ ...parsed, orgId, createdBy: userId });
      return { ok: true, data: meeting };
    } catch (err) {
      return toActionError(err);
    }
  });
}
```

Order is non-negotiable: span wrapper, Zod parse, auth assertion, service call, error mapping. The `ActionResult<T>` discriminator lets the client narrow without try/catch around an RPC:

```ts
export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string; fields?: Record<string, string> } };
```

`assertOrg()` reads the Clerk session, resolves the active organization, and throws `ForbiddenError` if the user is not a member. Never accept `orgId` from the client; derive it from the session.

---

## 5. Route Handlers

All handlers declare runtime explicitly so reviewers can see at a glance:

```ts
// app/api/meetings/[id]/transcript/route.ts
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
```

Use the Edge runtime only when the handler genuinely fits (no Node APIs, no heavy deps); the default is Node so Drizzle and the Gemini SDK work without polyfills.

Streaming endpoints return a `Response` with `Content-Type: text/event-stream` and emit `data:` lines terminated by `\n\n`. Always close the stream on the client disconnect.

Validate query and body through Zod. Errors flow through a single helper that produces RFC 7807 Problem Details:

```ts
export function errorResponse(problem: AppError): Response {
  return new Response(
    JSON.stringify({
      type: problem.code,
      title: problem.message,
      status: problem.httpStatus ?? 500,
      correlationId: problem.correlationId,
    }),
    { status: problem.httpStatus ?? 500, headers: { "content-type": "application/problem+json" } },
  );
}
```

Mutations require an `Idempotency-Key` header; the handler stores `(orgId, key, requestHash, response)` in `idempotency_records` and replays the prior response on collision.

---

## 6. Data layer (Drizzle ORM)

Every query lives in `packages/db/queries/*`. App code imports query functions; it does not assemble SQL inline. The single exception is `packages/db/sql/`, which holds raw migration scripts.

Every table has an `org_id` column (`uuid`, not null, indexed). Row-level security policies enforce isolation at the database level; application code still includes `eq(table.orgId, orgId)` in every `where` clause, because RLS is defense in depth and a missing policy must not be a single point of failure.

Naming: tables are snake_case plural (`meetings`, `action_items`, `transcript_segments`). Columns are snake_case (`created_at`, `org_id`). Drizzle relations are explicit:

```ts
export const meetings = pgTable("meetings", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id")
    .notNull()
    .references(() => orgs.id),
  title: text("title").notNull(),
  status: meetingStatusEnum("status").notNull().default("queued"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const meetingsRelations = relations(meetings, ({ many, one }) => ({
  org: one(orgs, { fields: [meetings.orgId], references: [orgs.id] }),
  segments: many(transcriptSegments),
  actionItems: many(actionItems),
}));
```

Migrations are append-only. Never edit a merged migration; create a new one. Use prepared statements for hot reads (`db.query.meetings.findFirst.prepare('byId')`) and reuse the prepared instance.

A correct, tenant-scoped query:

```ts
// packages/db/queries/meetings.ts
import { eq, and } from "drizzle-orm";
import "server-only";
import { db } from "../client";
import { meetings } from "../schema";
import type { MeetingId, OrgId } from "@insightloop/schemas";

export async function findMeetingById(orgId: OrgId, id: MeetingId) {
  return db.query.meetings.findFirst({
    where: and(eq(meetings.orgId, orgId), eq(meetings.id, id)),
    with: { segments: true, actionItems: true },
  });
}
```

---

## 7. AI / Gemini code

Every call to Gemini goes through `packages/ai/src/client.ts`. Importing `GoogleGenAI` directly anywhere else fails ESLint via `no-restricted-imports`.

Prompt templates live in `packages/ai/src/prompts/`. Each prompt is a pure function from typed args to a string, never a string literal in app code:

```ts
// packages/ai/src/prompts/summarize-meeting.ts
import type { TranscriptSegment } from "@insightloop/schemas";

export function summarizeMeetingPrompt(args: {
  readonly transcript: ReadonlyArray<TranscriptSegment>;
  readonly participants: ReadonlyArray<string>;
}): string {
  return [
    "You are an executive assistant summarizing a meeting.",
    `Participants: ${args.participants.join(", ")}.`,
    "Output strict JSON matching the provided schema. Cite every claim with segment IDs.",
    "Transcript:",
    args.transcript.map((s) => `[${s.id} @${s.startMs}ms ${s.speaker}] ${s.text}`).join("\n"),
  ].join("\n\n");
}
```

Structured output schemas live in `packages/ai/src/schemas/` as Zod schemas, converted to JSON Schema via `zod-to-json-schema` at call time:

```ts
export const MeetingSummarySchema = z.object({
  tldr: z.string().min(20).max(500),
  highlights: z.array(
    z.object({
      text: z.string(),
      citations: z.array(SegmentCitationSchema).min(1),
    }),
  ),
  actionItems: z.array(ActionItemSchema),
});
export type MeetingSummary = z.infer<typeof MeetingSummarySchema>;
```

Model selection lives in one place, `packages/ai/src/models.ts`, mapping features to models and thinking budgets:

```ts
export const MODELS = {
  "meeting.summarize": {
    primary: "gemini-2.5-pro",
    fallback: "gemini-2.5-flash",
    thinkingBudget: 4096,
    timeoutMs: 120_000,
  },
  "meeting.extractActions": {
    primary: "gemini-2.5-flash",
    thinkingBudget: 1024,
    timeoutMs: 30_000,
  },
  "chat.realtime": { primary: "gemini-2.5-flash", thinkingBudget: 0, timeoutMs: 30_000 },
} as const satisfies Record<string, ModelConfig>;
```

Every AI call records `usageMetadata` (prompt tokens, candidate tokens, thinking tokens, cached tokens) to the `ai_calls` audit table with `orgId`, `meetingId`, model, latency, and cost. This is non-optional.

Retry policy: retry on 429 and 5xx with exponential backoff starting at one second, doubling, capped at thirty-two seconds, with thirty percent jitter, five attempts max. Honor `Retry-After`. On three consecutive 503s, fall back from Pro to Flash for the next call; record the downgrade in telemetry.

Timeouts are explicit per call: thirty seconds default, one hundred twenty seconds for Pro on long context.

---

## 8. Jobs (Trigger.dev)

Tasks are pure functions of input plus an explicit description of side effects. Inputs and outputs are Zod-parsed; the runtime parses on entry and exit.

Idempotency is keyed by `(meetingId, stepName)`. The first thing a task does after parsing input is check the `job_runs` table; if the step is `succeeded`, it returns the cached output.

```ts
export const transcribeMeetingTask = task({
  id: "meeting.transcribe",
  retry: {
    maxAttempts: 5,
    factor: 2,
    minTimeoutInMs: 1_000,
    maxTimeoutInMs: 60_000,
    randomize: true,
  },
  run: async (raw, ctx) => {
    const input = TranscribeInputSchema.parse(raw);
    const idempotencyKey = `${input.meetingId}:transcribe`;
    const cached = await jobRuns.findSucceeded(idempotencyKey);
    if (cached) return cached.output;

    await emitProgress(input.meetingId, { step: "transcribe", state: "running" });
    const output = await transcriptionService.run(input);
    await jobRuns.markSucceeded(idempotencyKey, output);
    await emitProgress(input.meetingId, { step: "transcribe", state: "done" });
    return output;
  },
});
```

Long-running operations split into sub-tasks with checkpoints so a crash mid-way does not redo finished work. Progress events go to a meeting status row; the UI subscribes via Server-Sent Events or polling.

---

## 9. Validation and schemas (Zod)

One Zod schema per concept, defined once in `packages/schemas`, exported alongside its inferred type:

```ts
export const ActionItemSchema = z.object({
  id: z.string().uuid().brand<"ActionItemId">(),
  meetingId: MeetingIdSchema,
  ownerId: UserIdSchema.optional(),
  title: z.string().min(3).max(280),
  dueDate: z.coerce.date().optional(),
  status: z.enum(["open", "in_progress", "done", "cancelled"]),
  citations: z.array(SegmentCitationSchema).min(1),
});
export type ActionItem = z.infer<typeof ActionItemSchema>;
```

Schemas are reused across boundaries: the same `ActionItemSchema` validates the Server Action input, the Drizzle insert payload, and the Gemini structured output. Drift between layers is impossible by construction.

Cross-field rules use `.refine`:

```ts
export const CreateActionItemSchema = ActionItemSchema.omit({ id: true }).refine(
  (v) => !v.dueDate || v.dueDate > new Date(),
  { message: "dueDate must be in the future", path: ["dueDate"] },
);
```

Branded IDs come from Zod, never invented ad hoc: `z.string().uuid().brand<'MeetingId'>()`.

---

## 10. Errors

`AppError` is the base; subclasses add semantic meaning and HTTP status:

```ts
export class AppError extends Error {
  readonly code: string;
  readonly httpStatus?: number;
  readonly correlationId: string;
  readonly fields?: Record<string, string>;
  constructor(args: {
    code: string;
    message: string;
    httpStatus?: number;
    cause?: unknown;
    fields?: Record<string, string>;
  }) {
    super(args.message, { cause: args.cause });
    this.code = args.code;
    this.httpStatus = args.httpStatus;
    this.correlationId = currentCorrelationId();
    this.fields = args.fields;
  }
}

export class ValidationError extends AppError {
  constructor(zodError: z.ZodError) {
    super({
      code: "validation_error",
      message: "Invalid input",
      httpStatus: 400,
      fields: zodErrorToFields(zodError),
    });
  }
}
export class NotFoundError extends AppError {
  constructor(what: string) {
    super({ code: "not_found", message: `${what} not found`, httpStatus: 404 });
  }
}
export class ForbiddenError extends AppError {
  /* 403 */
}
export class ConflictError extends AppError {
  /* 409 */
}
export class RateLimitError extends AppError {
  /* 429 */
}
export class AIError extends AppError {
  /* 502 from upstream model */
}
export class ExternalServiceError extends AppError {
  /* 502/504 */
}
```

Domain functions throw. Boundaries catch, log with structured fields, and produce the user-facing shape. Swallowing an error is never acceptable: `catch (e) {}` is a lint error. Every error includes the `correlationId` that flows through the request context.

---

## 11. Logging and observability

Single logger import everywhere:

```ts
import { logger } from "@/lib/logger";
logger.info({ meetingId, durationMs }, "meeting.transcribed");
```

The logger is Pino, structured JSON, no pretty-printing in production. Required fields on every log: `level`, `msg`, `service`, `correlationId`, plus contextual `route`, `orgId`, `userId`, `meetingId` where available.

`console.log` outside tests is a lint error. There is one logger; use it.

Spans wrap domain operations:

```ts
export function withSpan<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const span = tracer.startSpan(name);
  return fn()
    .catch((err) => {
      span.recordException(err);
      throw err;
    })
    .finally(() => span.end());
}
```

LLM calls are recorded through the Langfuse wrapper inside `packages/ai`; the wrapper records prompt, completion, tokens, latency, and parent trace ID.

---

## 12. Performance budgets

Client (Lighthouse, p75 across the active user base):

- LCP under 2.5 seconds
- INP under 200 milliseconds
- CLS under 0.1

Server (p95):

- Route handlers under 500 milliseconds excluding LLM streams
- LLM first-token under 2 seconds
- Database queries under 100 milliseconds; alerts fire above 250 milliseconds

Batch jobs (p95):

- AI processing for a one-hour meeting under 10 minutes end-to-end

Performance regressions are blockers. The CI runs Lighthouse CI on a synthetic meeting page; budget breaches fail the build.

---

## 13. Security checklist

Every PR that adds an input, an external call, or a stored value is reviewed against this list:

- All inputs Zod-parsed at the boundary
- All AI outputs treated as untrusted; never injected as HTML without DOMPurify sanitization
- Content Security Policy set in `next.config.mjs`, no `unsafe-inline` in production
- CORS strict, explicit origin allowlist, never `*`
- Cookies set `httpOnly`, `secure`, `sameSite: 'lax'`; long-lived tokens never in cookies
- Secrets via env, accessed only through `lib/env.ts`; `.env.example` lists keys with placeholder values, never real ones
- Dependabot weekly; Snyk on every PR; high-severity findings block merge
- Auth: Clerk session required on every authenticated route; `assertOrg()` at the entry of every Server Action

---

## 14. Testing

The pyramid:

- **Unit (Vitest):** pure functions, schemas, formatters, reducers. Files colocated as `foo.ts` plus `foo.test.ts`.
- **Integration (Vitest):** Server Actions and database queries, running against a Neon branch spun up per CI job. Files named `*.int.test.ts`.
- **End-to-end (Playwright):** critical user journeys (upload meeting, view summary, copy share link, accept action item). Files in `e2e/*.spec.ts`.
- **LLM evals:** a golden dataset of fifty hand-labeled meetings with expected summaries, action items, and citations. The Gemini Batch API runs nightly; quality regressions on F1, citation recall, or hallucination rate trip a PagerDuty alert.

Coverage minimums (lines, enforced in CI): 80% for `packages/db`, `packages/ai`, `packages/schemas`. UI packages have no minimum; they are covered by E2E.

No `it.skip` or `describe.skip` in main. Flaky tests get a `flaky:` label, an owner, and a seven-day SLO to fix or delete.

```ts
import { describe, it, expect } from "vitest";
import { CreateActionItemSchema } from "./action-items";

describe("CreateActionItemSchema", () => {
  it("rejects past due dates", () => {
    const result = CreateActionItemSchema.safeParse({
      meetingId: "00000000-0000-0000-0000-000000000001",
      title: "Send notes",
      dueDate: new Date("2020-01-01"),
      status: "open",
      citations: [{ segmentId: "s1", startMs: 0, endMs: 1000 }],
    });
    expect(result.success).toBe(false);
  });
});
```

---

## 15. Git and PR workflow

Branch names: `feat/`, `fix/`, `chore/`, `refactor/`, `docs/`, `test/`, followed by a short slug (`feat/diarization-speaker-labels`).

Commits follow Conventional Commits with a scope: `feat(meetings): add diarization`, `fix(ai): retry on 503 from gemini`. Commit messages are how Changesets and the changelog are generated; they matter.

One concern per PR, five hundred lines of diff or fewer. The PR template requires: what, why, test plan, screenshots if UI, risks.

Required CI gates: lint, typecheck, unit, integration, build, E2E smoke. Two reviewer approvals are required for any change touching `packages/ai`, `packages/db`, or `infra/migrations`. One approval for everything else.

Merges to main are squash merges. A Changesets entry is required for any change to a public package.

---

## 16. Code style (linting and formatting)

ESLint flat config (`eslint.config.js`) with these plugins enabled across the monorepo: `@typescript-eslint`, `next/core-web-vitals`, `eslint-plugin-import`, `eslint-plugin-react`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y`, `eslint-plugin-promise`, `eslint-plugin-unicorn`.

Prettier 3 enforces: 100-column line length, single quotes, trailing commas everywhere, semicolons required.

Import order, enforced by `eslint-plugin-import` with auto-fix:

1. Side-effect imports (`import 'server-only'`)
2. Node built-ins (`node:fs`)
3. External packages
4. `@`-aliased internal imports (`@/lib/logger`, `@insightloop/db`)
5. Relative imports

Within each group, alphabetize. Type-only imports go in the same group as their value counterparts and use `import type`.

Tailwind classes are merged with `tailwind-merge` plus `clsx`; never concatenate class strings manually. The Tailwind class-order Prettier plugin sorts them.

No default exports except where Next.js requires them: pages, layouts, route handlers, `loading.tsx`, `error.tsx`, middleware. Everywhere else, named exports only; default exports defeat refactoring tools and rename consistency.

Filenames: kebab-case for non-React modules (`action-items.ts`, `meeting-service.ts`), PascalCase for React components (`TranscriptPlayer.tsx`).

---

## 17. Comments and docs

Default: no comments. The code is the documentation; a name change is cheaper than a stale comment.

Comment only when WHY is non-obvious: a regulatory constraint, a perf workaround, an upstream bug. The comment should describe the reason, not the mechanics.

```ts
// Gemini Pro returns empty candidates instead of erroring on safety blocks;
// upstream bug https://example.com/google-genai/issues/1234.
// Treat empty candidates as a retryable AIError.
if (response.candidates?.length === 0) {
  throw new AIError({
    code: "gemini_empty_candidates",
    message: "No candidates returned",
    httpStatus: 502,
  });
}
```

Exported public APIs of packages (DB query functions, AI functions, schemas) have JSDoc with a one-line summary, parameter notes if non-obvious, and a usage example when the call site is not self-explanatory.

File header comments are banned except where licensing requires them.

Architectural decisions affecting more than one package, or reversing an earlier decision, get an ADR in `docs/decisions/NNNN-title.md` with context, decision, and consequences.

---

## 18. Anti-patterns (banned, fail review on sight)

- `any`, `as` casts, `// @ts-ignore`, `// @ts-expect-error` without a tracking issue
- Raw SQL outside `packages/db/sql`
- Calling `GoogleGenAI` directly outside `packages/ai`
- Reading `process.env` outside `lib/env.ts`
- Catching and swallowing errors (`catch (e) {}` or `catch { /* ignore */ }`)
- `useEffect` for data fetching (use Server Components or TanStack Query)
- Default exports for non-Next-required files
- Wide PRs touching unrelated files
- Generated files committed without lockfile updates
- Cross-package imports without explicit barrel exports
- Forgetting the tenant guard in a Server Action
- String literals in JSX where i18n is needed
- `Date.now()` for things that need monotonic timing (use `performance.now()`)
- Mutating function arguments

---

## 19. Code examples (top five mistakes, before and after)

### 19.1 Server Action without auth guard

Before:

```ts
"use server";
export async function archiveMeeting(input: { meetingId: string }) {
  await db.update(meetings).set({ archivedAt: new Date() }).where(eq(meetings.id, input.meetingId));
  return { ok: true };
}
```

After:

```ts
"use server";
import "server-only";

export async function archiveMeeting(input: unknown): Promise<ActionResult<{ id: MeetingId }>> {
  return withSpan("action.archiveMeeting", async () => {
    const { meetingId } = ArchiveMeetingSchema.parse(input);
    const { orgId } = await assertOrg();
    try {
      const id = await meetingService.archive({ orgId, meetingId });
      return { ok: true, data: { id } };
    } catch (err) {
      return toActionError(err);
    }
  });
}
```

### 19.2 Using `as` instead of Zod parse

Before:

```ts
const body = (await request.json()) as CreateMeetingInput;
await meetingService.create(body);
```

After:

```ts
const body = CreateMeetingSchema.parse(await request.json());
await meetingService.create(body);
```

The `as` cast lies to the compiler; a malformed payload corrupts state silently. The parse refuses to continue.

### 19.3 Calling Gemini outside the `ai` package

Before:

```ts
// app/server/meetings/summarize.ts
import { GoogleGenAI } from "@google/genai";
const genai = new GoogleGenAI({ apiKey: process.env.GEMINI_KEY! });
const r = await genai.models.generateContent({ model: "gemini-2.5-pro", contents: prompt });
```

After:

```ts
// app/server/meetings/summarize.ts
import { ai } from "@insightloop/ai";

const summary = await ai.summarizeMeeting({ transcript, participants, orgId, meetingId });
```

The `ai` facade handles retries, fallbacks, structured output parsing, telemetry, and the `ai_calls` audit row. The app never sees the SDK.

### 19.4 `useEffect` for data fetching

Before:

```tsx
"use client";
export function MeetingList() {
  const [data, setData] = useState<Meeting[] | null>(null);
  useEffect(() => {
    fetch("/api/meetings")
      .then((r) => r.json())
      .then(setData);
  }, []);
  if (!data) return <Spinner />;
  return (
    <ul>
      {data.map((m) => (
        <li key={m.id}>{m.title}</li>
      ))}
    </ul>
  );
}
```

After:

```tsx
// Server Component
import { listMeetings } from "@/server/meetings/queries";

export async function MeetingList({ orgId }: { orgId: OrgId }) {
  const meetings = await listMeetings(orgId);
  return (
    <ul>
      {meetings.map((m) => (
        <li key={m.id}>{m.title}</li>
      ))}
    </ul>
  );
}
```

The Server Component runs once on the server, streams HTML, ships zero JavaScript for the list, and uses the same query function that integration tests cover.

### 19.5 Drizzle query without tenant scope

Before:

```ts
export async function findMeetingById(id: string) {
  return db.query.meetings.findFirst({ where: eq(meetings.id, id) });
}
```

After:

```ts
export async function findMeetingById(orgId: OrgId, id: MeetingId) {
  return db.query.meetings.findFirst({
    where: and(eq(meetings.orgId, orgId), eq(meetings.id, id)),
  });
}
```

Without the `orgId` predicate, a malicious or buggy caller can read any organization's meeting. RLS would still block the query, but the application code must not depend on RLS as the only line of defense.

---

## 20. Accessibility (WCAG 2.2 AA)

- Color contrast: body text 4.5 to 1, large text 3 to 1. The design tokens in `packages/design-system` are pre-checked; deviating from the tokens requires an a11y review.
- Keyboard reachable everywhere: every interactive element is tab-focusable, has a visible focus ring (default Tailwind `focus-visible:ring-2` plus brand color), and supports the expected key (Enter, Space, Escape).
- ARIA labels on icon-only buttons: `<button aria-label="Copy share link">`.
- Captions and transcripts on the uploaded video player; users can toggle them and they are searchable.
- The transcript scrubber respects `prefers-reduced-motion`; smooth-scroll falls back to instant.
- Form fields are labeled, errors are announced via `aria-live`, and the focus moves to the first invalid field on submit.

The Playwright suite includes axe-core scans on every primary route; new violations fail CI.

---

## 21. Internationalization

All user-facing strings flow through `next-intl`. String literals in JSX are a lint error.

```tsx
"use client";
import { useTranslations } from "next-intl";

export function MeetingHeader({ title }: { title: string }) {
  const t = useTranslations("meeting.header");
  return (
    <header>
      <h1>{title}</h1>
      <p>{t("createdAt", { date: meeting.createdAt })}</p>
    </header>
  );
}
```

Dates use `Intl.DateTimeFormat` with the user's locale; never `Date.prototype.toString()` or `toLocaleString()` without an explicit locale argument. Numbers go through `Intl.NumberFormat`. Lists sort with `Intl.Collator(locale)`.

Translation files live in `packages/i18n/messages/{locale}.json`; missing keys fall back to English and emit a warning in dev.

---

## 22. Reviewing AI-generated code

InsightLoop's contributors use AI assistants. The bar for AI-generated diffs is the same bar as human diffs, applied skeptically:

- Verify every claim about types and SDK behavior against actual docs. Hallucinated APIs are common in model output; a method that "looks right" may not exist.
- Run the diff locally. Never trust "I added tests" without seeing the test file, watching it fail without the change, and watching it pass with the change.
- Treat any newly introduced `any`, `as`, or `eslint-disable` as a red flag. Either the model gave up on a real type or it produced something it could not prove correct.
- For AI prompts and Gemini integration code, review in this order: the Zod output schema first (what shape are we promising users), then the prompt (does it actually elicit that shape), then the call site (is retry, fallback, and telemetry in place).
- Confirm tenant guards and idempotency keys are present. Generated code is statistically biased toward the simplest happy path, which omits exactly these.

If the diff is too large to review carefully, ask for it to be split before reviewing further. Approving a large AI-generated diff under time pressure is how regressions ship.

---

## Related documents

- `docs/FEATURES.md` — feature catalog and acceptance criteria
- `docs/PRODUCT_DOC.md` — product vision, user personas, and roadmap
- `docs/DESIGN.md` — visual system, components, and interaction patterns
- `docs/TECH_STACK.md` — runtime and infrastructure decisions
- `docs/FOLDER_STRUCTURE.md` — monorepo layout, package boundaries, and import rules
- `docs/GEMINI_INTEGRATION.md` — model selection, prompt patterns, structured output, and eval methodology
