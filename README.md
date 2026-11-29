# WatIf

[![CI](https://github.com/bhat-pranav/watif/actions/workflows/ci.yml/badge.svg)](https://github.com/bhat-pranav/watif/actions/workflows/ci.yml)

A local-first grade planner for Waterloo students. It turns course outlines into a gradebook for each course and the whole term, then answers one question: **what do I need on the rest to hit my target?**

No accounts, no AI, no server. Your grades never leave your device.

<img src="docs/screenshot.png" alt="WatIf course screen at phone width: component scores and the result 'Need 76.0% on each remaining item'" width="320" />

Not affiliated with or endorsed by the University of Waterloo. WatIf estimates; your instructor's grading is final.

## Features

- Course and term averages that update as you enter grades, with editable assumptions for ungraded work.
- Waterloo grading rules: best N of M, final replaces midterm, pass requirements, bonus, excused items.
- Target solver for a course or the term average, with benchmark ladders. Required scores round up, so following the advice always meets the target. It also reports secured and impossible cases.
- Import from an Outline HTML file you saved yourself, parsed in your browser. Rules found in the prose appear as suggestions that you confirm.
- Share a course's structure (never grades) as a link.
- Backup and restore as JSON. Works offline and installs as a PWA.

## Privacy, and how to check it

- Data lives in your browser's IndexedDB. There is no backend.
- A strict Content-Security-Policy (`default-src 'self'`, no remote origins) is set in `vercel.json` and `apps/web/public/_headers`. A unit test checks that it is strict and that both files match.
- An end-to-end test records every network request in a full session and fails on anything other than same-origin static GETs (`e2e/network-silence.spec.ts`).
- Share codes sit in the URL fragment, which browsers don't send to servers, and their schema has no score fields.
- Outline files are read, parsed and dropped. Only extracted structure is saved.
- "Delete all data" wipes IndexedDB, service workers and caches.

The in-app [privacy page](apps/web/src/routes/Privacy.tsx) says the same in plain language.

## Stack

pnpm workspaces, TypeScript (strict), Vite, React, Zustand, Dexie, Zod, Tailwind, vite-plugin-pwa. Tests: Vitest with fast-check, Playwright, axe-core, Lighthouse CI.

```text
apps/web                React PWA
packages/engine         pure TS grade math and solvers, no runtime deps
packages/outline-parser Outline HTML to a course draft (DOM only, no network)
packages/schema         Zod schemas, share-code codec, backup format
e2e/                    Playwright flows, network-silence, offline, a11y
```

Requirements and the milestone plan are in [docs/PRD.md](docs/PRD.md).

## Develop

```sh
pnpm install
pnpm typecheck && pnpm lint && pnpm test && pnpm build
pnpm check:bundle   # JS under 250 KB gzipped
pnpm e2e            # needs a build; serves it with vite preview
pnpm lhci           # Lighthouse: performance, accessibility, best practices >= 90
```

Never commit real outline HTML. Use `fixtures/private/`, which is git-ignored.

## Licence

MIT
