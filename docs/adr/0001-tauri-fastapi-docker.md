# ADR-0001: Tauri shell, React frontend, FastAPI backend, Docker Compose

- **Status:** Accepted
- **Date:** 2026-05-16
- **Deciders:** repo owner
- **Supersedes:** _(none — initial framework decision)_

> Filename retains `electron-shell` for historical link stability. The decision is **Tauri**, not Electron.

## Context

summit ships three surfaces:

1. **Dashboard** — folders, charts, meeting summaries. Mostly interactive widgets.
2. **Live transcript overlay** — frameless, always-on-top window over the user's meeting app. Needs system audio/mic capture and global hotkeys.
3. **Local backend** — transcription orchestration (Deepgram/AssemblyAI/Whisper) and summarisation (Anthropic/OpenAI). The user wants this **local**: a Python process on the user's machine, not a hosted service.

CLAUDE.md asks for an explicit decision before any framework lands.

## Decision

Three pieces, glued together by Docker Compose and a Makefile.

| Folder     | Stack                                   | Role                                                                                  |
| ---------- | --------------------------------------- | ------------------------------------------------------------------------------------- |
| `web/`     | Vite + React 19 + TypeScript + Tailwind | Frontend. Same code runs in browser and in Tauri.                                     |
| `api/`     | Python 3.12 + FastAPI + uvicorn         | Local backend. Talks to transcription/LLM providers. Runs in Docker for parity.       |
| `desktop/` | Tauri 2 (Rust)                          | Thin native shell. Loads `web/dist`. Adds always-on-top overlay window + native APIs. |

Orchestration:

- **`docker-compose.yml`** — spins up `api` (and optionally `web` in containerised dev). Single source of truth for local services.
- **`Makefile`** — the top-level command surface across three languages (TS, Rust, Python). One `make dev` works regardless of which app you're touching.

### Why Tauri (not Electron)

- **~5–10MB bundle** vs Electron's ~150MB. Matters for a desktop install.
- **Rust shell** — better memory profile and faster startup than V8 + Node.
- **Same web frontend** — Tauri wraps Vite's output via a system WebView. No code change to the React side.
- **Multi-window** support out of the box (`tauri.conf.json` → `app.windows[]`), which fits the dashboard-plus-overlay split.

Tradeoff: Rust toolchain required for desktop builds (`rustup`). Web devs touching only React don't need it.

### Why FastAPI (not Hono/Bun, not Next.js API routes)

- **Python ecosystem for ML/audio** — Whisper, pyannote, transformers all live here. Even if we use hosted APIs first, keeping the door open matters.
- **Async-first** (uvicorn + asyncio) — meeting transcription is long-running streaming work.
- **Pydantic** gives us schemas the React side can mirror with zod, and OpenAPI generation is free.
- **Runs anywhere** — Docker today, on-prem or self-hosted later. Not coupled to a JS runtime.

### Why Docker Compose (not bare `uvicorn`)

- One command (`make up`) to start the local backend. No "did you `pip install`?", no "wrong Python version".
- Reproducible CI environment.
- Foundation for adding redis/postgres later without rewriting orchestration.

### Why a Makefile (not Bun scripts, not Turborepo)

- Three languages (TS, Rust, Python) means one runner has to span them. `bun run` can't drive `cargo` or `uv` cleanly across folders.
- Makefiles are universally understood, no extra install.
- Each app keeps its own `package.json` / `Cargo.toml` / `pyproject.toml` and is self-contained. No workspace hoisting, no Turborepo, no monorepo glue.

## Consequences

### Positive

- Web frontend deploys today to any static host; desktop ships when the overlay needs native APIs.
- Backend runs identically in dev, CI, and on user machines (all Docker).
- Each folder is independently buildable and testable — no cross-folder coupling beyond HTTP.
- Replacing any piece (e.g. swapping FastAPI for Hono later) is a folder rewrite, not an architecture migration.

### Negative

- Three toolchains to install (Bun, Rust, Python). Mitigated: Makefile has `make bootstrap` to install everything in one go.
- No shared types between TS and Python without codegen. **Follow-up:** generate TS types from FastAPI's OpenAPI schema (`openapi-typescript`).
- Tauri requires platform-specific build steps for shipping installers (Wix on Windows, etc.). Deferred until v1.

### Follow-ups

- ADR-0002: OpenAPI → TypeScript codegen pipeline.
- ADR-0003: Auth strategy for the local backend (assume `127.0.0.1`-only, token in env).
- ADR-0004: Audio capture path (Tauri Rust plugin vs Python via WebSocket).

## Layout

```
summit/
├── web/                  # Vite + React + TS. Frontend, same code in browser and Tauri.
│   ├── src/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   └── tsconfig.json
├── api/                  # Python FastAPI. Local backend.
│   ├── app/
│   ├── tests/
│   ├── pyproject.toml
│   └── Dockerfile
├── desktop/              # Tauri 2 shell.
│   ├── src-tauri/
│   │   ├── src/
│   │   ├── Cargo.toml
│   │   └── tauri.conf.json
│   └── package.json
├── docker-compose.yml    # Runs api (and dev profile for web).
├── Makefile              # Top-level commands: dev, build, test, lint, up, down.
├── docs/adr/
└── ... (root tooling: eslint, prettier, commitlint)
```
