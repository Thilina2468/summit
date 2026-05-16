# Contributing to summit

Short, opinionated guide. Keep PRs small and focused.

## Setup

```bash
bun install
cp .env.example .env   # fill in any keys you actually need
bun run check          # confirms your environment works
```

## Workflow

1. Branch off `main`: `git checkout -b feat/<short-slug>` or `fix/<short-slug>`.
2. Make the change. Add or update tests.
3. Run `bun run check` until it passes.
4. Commit using **Conventional Commits**:
   - `feat: add transcript folder sidebar`
   - `fix: handle empty meeting list`
   - `chore: bump deps`
   - `docs: clarify env vars`
   - `refactor: extract summariser client`
   - `test: cover folder rename edge case`
5. Push and open a PR using the template.

Commit messages are validated by commitlint via a `commit-msg` git hook — installed automatically by `bun install` (`simple-git-hooks`).

## Code style

- **TypeScript strict.** Avoid `any`; prefer explicit types and type guards.
- **Imports:** use the `@/` alias for `src/` and `@tests/` for `tests/`.
- **Formatting:** Prettier owns formatting; do not hand-format. `bun run format` before committing (lint-staged does this automatically pre-commit).
- **Lint:** Fix all ESLint errors. Warnings are encouraged but tolerated.
- **Logging:** `console.log` is a warning. Use `console.info` / `console.warn` / `console.error` and pick the right level. Replace ad-hoc logging with a real logger when one is wired in.

## Tests

- Co-locate small unit tests as `*.test.ts` next to the code, or put cross-module tests under `tests/`.
- Use Vitest. No globals — import `describe`/`it`/`expect` explicitly.
- For network/LLM/transcription clients, write tests against a fake/stub. Don't mock the database when integration tests exist — hit a real one.

## Pull requests

- Use the PR template; keep `What / Why / How` short.
- One logical change per PR. If you find yourself writing "also", consider splitting.
- Include screenshots/recordings for UI changes.
- CI must be green.

## Security

- Never commit secrets. `.env` is git-ignored; `.env.example` documents the variable names only.
- Report security issues privately — see [`SECURITY.md`](./SECURITY.md).
