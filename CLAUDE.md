# WatIf — project rules for Claude Code

Read docs/PRD.md before planning any milestone. The PRD wins over assumptions.

## Architecture

- pnpm monorepo: apps/web, packages/{engine,outline-parser,schema}.
- packages/engine is PURE: no React, no DOM, no I/O, no Date.now(), no runtime deps.
- All persisted shapes come from packages/schema (Zod). Never hand-write a duplicate type.
- Percentages are 0..100 numbers everywhere. Never fractions.

## Rules

- Tests first for engine and parser. Never change a golden test's expected value to make it pass; stop and ask.
- Required scores round UP; never round intermediate values.
- Privacy: no network calls with user data, no third-party scripts/fonts/CDNs, share payloads never contain scores.
- Never commit real outline HTML; use fixtures/private/ (git-ignored).
- Parse outline HTML only with DOMParser; never inject it into the live DOM.
- TypeScript strict + noUncheckedIndexedAccess; no `any` without a comment explaining why.
- Mobile-first; test at 390px width.

## Workflow

- One milestone per session. Plan mode first; list files to touch and tests to add.
- Run `pnpm typecheck && pnpm lint && pnpm test` before declaring done.
- Conventional commits (feat:, fix:, test:, chore:).
