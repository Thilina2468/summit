# summit

> Meeting summariser with a dashboard, graphs, folder organisation, and a live transcript overlay.

The framework choice (Next.js / Astro / Vite + React / etc.) is intentionally **not** locked in yet — this repo currently ships the tooling foundation (Bun, TypeScript strict, ESLint, Prettier, Vitest, CI, commit hooks) so the eventual framework drops in cleanly.

## Quickstart

```bash
# Prereqs: Bun >= 1.3, Node >= 20 (for editor tooling)
bun install
bun run dev        # runs src/index.ts in watch mode
bun run test       # vitest
bun run check      # typecheck + lint + format:check + test
```

## Scripts

| Script                  | What it does                       |
| ----------------------- | ---------------------------------- |
| `bun run dev`           | Run `src/index.ts` with hot reload |
| `bun run build`         | Bundle to `dist/`                  |
| `bun run typecheck`     | `tsc --noEmit` (strict)            |
| `bun run lint`          | ESLint over the repo               |
| `bun run lint:fix`      | ESLint with `--fix`                |
| `bun run format`        | Prettier write                     |
| `bun run format:check`  | Prettier check (CI-friendly)       |
| `bun run test`          | Vitest single run                  |
| `bun run test:watch`    | Vitest watch mode                  |
| `bun run test:coverage` | Vitest with v8 coverage            |
| `bun run check`         | All of the above in one shot       |

## Project layout

```
summit/
├── src/           # application code (entry: src/index.ts)
├── tests/         # vitest tests (also picks up src/**/*.test.ts)
├── scripts/       # repo automation / one-shot scripts
├── docs/          # design notes, ADRs, diagrams
├── .github/       # CI, PR/issue templates, dependabot
└── ...            # tooling configs at repo root
```

## Environment

Copy `.env.example` to `.env` and fill in the keys you actually need. **Never commit `.env`.** The example file is the canonical list of supported variables — add new ones there when you wire them up.

## Tooling

- **Runtime / package manager:** Bun (`packageManager: bun@1.3.9`)
- **Language:** TypeScript strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, ...)
- **Lint:** ESLint flat config with `typescript-eslint` (type-checked rules) + Prettier compat
- **Format:** Prettier (`.prettierrc.json`)
- **Test:** Vitest with v8 coverage
- **Commits:** Conventional Commits enforced by commitlint
- **Hooks:** `simple-git-hooks` runs `lint-staged` pre-commit and `commitlint` on commit-msg
- **CI:** GitHub Actions (`.github/workflows/ci.yml`) — typecheck + lint + format + test on PR/push
- **Deps:** Dependabot weekly bumps for npm + actions

## Contributing

See [`CONTRIBUTING.md`](./CONTRIBUTING.md).

## Direction (rough, not finalised)

Likely features as the project grows:

- Dashboard with folders for organising meetings
- Charts/graphs over meeting metadata (duration, sentiment, topics, participants)
- Live transcript overlay (probably a separate browser/electron-style surface)
- Transcript ingestion (Deepgram / AssemblyAI / Whisper) + summarisation (Anthropic / OpenAI)

When a framework is picked, drop it in under `src/` and update this section.

## Storage & chunk retention

Meeting audio is uploaded in chunks via `POST /api/upload-chunk` and stored at:

```
meetings/{meetingId}/chunks/chunk-{N}.webm   ← raw MediaRecorder chunks
meetings/{meetingId}/audio.webm              ← merged audio (canonical)
```

`POST /api/finalize` concatenates the chunks into `audio.webm`, sets the meeting's `audioKey`, and runs the processing pipeline. The raw chunks are intentionally **not** deleted on the application side — they stay around as a recovery artefact in case the merged file is ever found to be corrupted.

For Cloudflare R2 deployments, retention is enforced by a bucket lifecycle rule that expires raw chunks after 15 days while leaving merged audio and downstream artefacts untouched. Configure once per bucket:

```bash
# Via Wrangler (preferred):
wrangler r2 bucket lifecycle add summit-audio \
  --id expire-meeting-chunks \
  --prefix "meetings/" \
  --suffix "/chunks/" \
  --expire-days 15
```

Or via the Cloudflare dashboard → R2 → bucket → Settings → Object Lifecycle Rules: match prefix `meetings/` and suffix `/chunks/`, action **Delete**, age **15 days**.

Local dev uses the filesystem provider (`.data/storage/`) and does not auto-expire chunks — they accumulate until you clear `.data/storage/` manually.

## License

MIT — see [`LICENSE`](./LICENSE).
