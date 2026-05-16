# summit — project context for Claude Code

## What this is

A meeting summariser with a dashboard, folder organisation, graph/chart views over meeting metadata, and a live transcript overlay. The framework is intentionally undecided — the repo currently ships only the tooling foundation.

## Stack baseline (what already exists)

- **Runtime:** Bun 1.3.x (`packageManager: bun@1.3.9`)
- **Language:** TypeScript strict (see `tsconfig.json`)
- **Quality gates:** ESLint flat config (type-checked), Prettier, Vitest
- **CI:** `.github/workflows/ci.yml` (typecheck / lint / format / test)
- **Commits:** Conventional Commits, enforced by commitlint via `simple-git-hooks`
- **Layout:** `src/`, `tests/`, `scripts/`, `docs/`, `.github/`

## Direction (not finalised — likely)

- Dashboard with folder tree for organising meetings
- Charts (likely **Recharts** or **visx**) for participation, duration, topics, sentiment
- Live transcript overlay — probably a separate page or browser extension surface
- Transcription via Deepgram / AssemblyAI / Whisper
- Summarisation via Anthropic / OpenAI (prefer Anthropic per user preference)

When a framework is picked, default candidates:

- **Next.js 15 + React 19** — strongest fit if we want SSR + API routes co-located
- **Astro + React islands** — if dashboard is mostly static with interactive widgets
- **Vite + React + a tiny API (Hono on Bun)** — leanest, most flexible

## Working rules (project-specific)

- Don't lock in a framework without an explicit decision in `docs/` (write an ADR-style note).
- Keep `src/` framework-agnostic for now; once a framework lands, move framework-specific code under `src/app/` or equivalent.
- Live-transcript and dashboard are likely **separate entry points** — design module boundaries so they can ship independently.
- No secrets in code; everything via `.env` (documented in `.env.example`).
- Run `bun run check` before declaring anything done.

## Useful commands

```bash
bun install
bun run dev
bun run check          # typecheck + lint + format:check + test
bun run test:watch
```

## When extending the repo

- New deps: add to `package.json`, justify in the PR. Prefer small, well-maintained libraries.
- New env vars: update `.env.example` AND the README.
- New entry points: add to `package.json` scripts and document in README.
- New folder under `src/`: add a one-line note in `docs/` if non-obvious.

## Skills to invoke proactively

Per user's global CLAUDE.md — for any UI/animation work in this repo, invoke:

- `frontend-design` / `impeccable` / `ui-ux-pro-max` for component design
- `design-motion-principles` **before** writing animation code
- IMPECCABLE audit pass before declaring a UI feature done
