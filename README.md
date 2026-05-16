# summit

> Meeting summariser with a dashboard, graphs, folder organisation, and a live transcript overlay.

Three pieces, glued together by Docker Compose and a Makefile:

| Folder     | Stack                              | Role                                            |
| ---------- | ---------------------------------- | ----------------------------------------------- |
| `web/`     | Vite + React 19 + TS + Tailwind v4 | Frontend. Same bundle ships to browser + Tauri. |
| `api/`     | Python 3.12 + FastAPI + uvicorn    | Local backend. Runs in Docker.                  |
| `desktop/` | Tauri 2 (Rust)                     | Native shell wrapping `web/dist`.               |

See [`docs/adr/0001-tauri-fastapi-docker.md`](./docs/adr/0001-tauri-fastapi-docker.md) for the rationale.

## Prerequisites

- **Bun** ≥ 1.3 — https://bun.sh
- **Docker** + **Docker Compose** — required for the api
- **Python** ≥ 3.11 — only if you want to run api locally without Docker
- **Rust** (`rustup`) — only if you want to build the desktop app
- **GNU Make** — for the top-level command surface

## Quickstart

```bash
cp .env.example .env       # add provider keys if you have them
make bootstrap             # installs web/ deps, builds api image
make dev                   # starts api in Docker + Vite dev server
```

Then open http://localhost:5173. The web app pings `/api/health` (proxied to the FastAPI container) and shows the status.

## Make targets

Run `make help` for the full list. Most common:

| Target             | What it does                                                 |
| ------------------ | ------------------------------------------------------------ |
| `make bootstrap`   | Install all deps (web + api). Desktop needs Rust separately. |
| `make dev`         | Start api in Docker, then run Vite dev server.               |
| `make dev-web`     | Vite only.                                                   |
| `make dev-api`     | FastAPI locally (no Docker).                                 |
| `make dev-desktop` | Tauri (spawns Vite dev server automatically).                |
| `make up` / `down` | Start / stop the api container.                              |
| `make logs`        | Tail api logs.                                               |
| `make build`       | Build web + desktop bundles.                                 |
| `make test`        | Run web (Vitest) + api (pytest) tests.                       |
| `make lint`        | ESLint (web) + ruff (api).                                   |
| `make check`       | Full quality gate: typecheck + lint + format + test.         |
| `make clean`       | Remove build outputs.                                        |
| `make nuke`        | Also wipe deps (`node_modules`, `.venv`).                    |

## Layout

```
summit/
├── web/                  # Vite + React + TS + Tailwind v4. Frontend.
│   ├── src/
│   ├── index.html
│   ├── package.json
│   └── vite.config.ts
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
├── docker-compose.yml
├── Makefile
├── docs/
│   └── adr/              # Architecture decision records
└── .github/              # CI, dependabot, templates
```

## Environment

Copy `.env.example` to `.env` and fill in keys. **Never commit `.env`.** The example file is the canonical list.

Vite proxies `/api/*` to whatever `VITE_API_URL` (or `http://localhost:8000` by default) resolves to — keeps frontend code agnostic of where the backend lives.

## Tooling

- **Language quality:** TypeScript strict, ruff (Python), rustfmt (Rust).
- **Lint:** ESLint flat config (web/desktop TS), ruff (api).
- **Format:** Prettier (TS/MD/JSON/YAML), ruff format (Python).
- **Test:** Vitest (web), pytest (api).
- **Commits:** Conventional Commits enforced by commitlint via `simple-git-hooks`.
- **CI:** Two parallel jobs in `.github/workflows/ci.yml` — `web` (Bun) and `api` (Python).

## Contributing

See [`CONTRIBUTING.md`](./CONTRIBUTING.md).

## License

MIT — see [`LICENSE`](./LICENSE).
