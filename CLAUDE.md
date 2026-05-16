# summit — project context for Claude Code

## What this is

A meeting summariser with a dashboard, folder organisation, graph/chart views over meeting metadata, and a live transcript overlay. The framework decision is documented in [`docs/adr/0001-tauri-fastapi-docker.md`](./docs/adr/0001-tauri-fastapi-docker.md).

## Architecture (decided)

| Folder     | Stack                                     | Role                                        |
| ---------- | ----------------------------------------- | ------------------------------------------- |
| `web/`     | Vite + React 19 + TS strict + Tailwind v4 | Frontend. Same bundle in browser and Tauri. |
| `api/`     | Python 3.12 + FastAPI + uvicorn           | Local backend. Runs in Docker.              |
| `desktop/` | Tauri 2 (Rust)                            | Native shell wrapping `web/dist`.           |

Orchestration: **Docker Compose** for the api, **Makefile** as the top-level command surface across all three languages. No workspaces, no Turborepo — each folder is self-contained.

## Stack baseline

- **Frontend (web/):** Bun 1.3.x, Vite 6, React 19, TypeScript strict, Tailwind v4, Vitest, Testing Library.
- **Backend (api/):** Python 3.12, FastAPI, uvicorn, pydantic-settings, pytest, ruff, mypy.
- **Desktop (desktop/):** Tauri 2, Rust toolchain (`rustup`), `@tauri-apps/cli`.
- **Repo tooling:** ESLint flat config (type-checked, React rules for web/), Prettier, commitlint via `simple-git-hooks`, lint-staged.
- **CI:** `.github/workflows/ci.yml` runs `web` (Bun) and `api` (Python) jobs in parallel.

## Working rules (project-specific)

- **Makefile is the entrypoint.** `make help` lists every command. Never document a workflow that bypasses Make unless there's a good reason.
- Each folder is independently buildable. Avoid cross-folder imports — talk over HTTP between web/ and api/, over IPC between desktop/ and web/.
- The web frontend must work in both a plain browser and inside Tauri. Don't reach for `@tauri-apps/api` from a component without a browser fallback.
- The api binds to `0.0.0.0:8000` inside its container; docker-compose maps to `127.0.0.1:8000` so it's not exposed externally.
- No secrets in code; everything via `.env` (documented in `.env.example`).
- New non-trivial decisions go under `docs/adr/000N-...md`.

## Useful commands

```bash
# from repo root
make bootstrap        # install web + api deps, build api image
make dev              # api in Docker + Vite dev server
make dev-desktop      # Tauri (auto-starts Vite)
make up / make down   # start / stop api
make logs             # tail api logs
make test             # vitest + pytest
make check            # typecheck + lint + format + test (full quality gate)
make help             # full command list
```

## When extending the repo

- New web deps: `cd web && bun add <pkg>`. Justify in the PR.
- New api deps: edit `api/pyproject.toml`, run `make rebuild` to bake them into the image.
- New env vars: update `.env.example` AND the README.
- New top-level folder: add a one-line note in `docs/` if non-obvious.
- New tauri command: add `#[tauri::command]` in `desktop/src-tauri/src/lib.rs`, register in `invoke_handler`, document in `desktop/README.md`.

## Skills to invoke proactively

For any UI/animation work in this repo, invoke:

- `frontend-design` / `impeccable` / `ui-ux-pro-max` for component design
- `design-motion-principles` **before** writing animation code
- IMPECCABLE audit pass before declaring a UI feature done
- `shadcn` for primitives — install target is `web/`
