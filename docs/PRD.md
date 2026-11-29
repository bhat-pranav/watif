# WatIf — V1 Product Requirements Document

Nov 28, 2026 · @Pranav Bhat

## Overview

WatIf is a free, public, local-first web app for Waterloo students. It turns course outlines into a gradebook for each course and for the whole term, then answers one question: **what do I need on the rest to hit my target?** V1 ships with manual setup plus a no-server import of the Outline offline HTML file. It has no accounts and no AI. Grades never leave the device.

**Problem.** Students track grades in spreadsheets they rebuild every term. They hand-compute what they need on finals, and they get rules wrong: best-5-of-7, final-replaces-midterm, must-pass-exams. Existing calculators handle one course and one target. They don't handle a term average or Waterloo's rule types.

**Goals (V1)**

1. Set up a term with up to about 8 courses in under 10 minutes, or under 3 using Outline HTML import.
2. Show live course and term averages as grades are entered, with editable assumptions for ungraded work.
3. Solve required scores for course targets and term-average targets, including impossible and already-secured cases.
4. Share a course's *structure* (no grades) with a classmate as a code or link.
5. Work well on phone and laptop, and offline once loaded.

**Success metrics (first term live)**

| Metric | Target |
| --- | --- |
| Calculation correctness | 100% of engine unit tests pass; zero confirmed math bugs reported |
| Outline HTML import success | ≥ 90% of SYDE/ENG outlines import top-level weights with no manual fix |
| Activation | ≥ 60% of visitors who create a term add ≥ 3 courses |
| Retention | ≥ 40% of activated users return in the final two weeks of term |
| Users | 50+ active users in your cohort and nearby programs by end of the first term |

**Non-goals (V1):** accounts or sync, AI parsing of PDFs and images, a Chrome extension, a public course library, non-Waterloo grading schemes, and LEARN grade import.

## Name and branding

Working name: **WatIf**. It's a pun on "what if", which is the product's core action: what if I get 70 on the final? It also carries the Waterloo "Wat" without sounding like an official UW tool. Swap the name anytime before launch; nothing in the code depends on it beyond a single constant.

| Name | Pun / angle | Strength | Risk |
| --- | --- | --- | --- |
| **WatIf** (pick) | "What if" scenarios | Names the core feature; short; memorable | Generic word; check domain/handle |
| WatNeed | "What do I need?" | Most literal for the needed-on-final use | Awkward to say |
| WatGrade | Wat + grade | Clearest category signal | Bland; close to official "Wat" names |
| GradeWatt | Grade + watt (power) | Distinct; energy/power visual identity | "Watt" spelling confuses the Waterloo link |
| WatMark | Wat + mark (Canadian for grade) | Canadian-native wording | Mark also means bookmark/trademark |
| WattLine | Watt + outline | Nods to the outline import | Hides what the app does |

**Affiliation caveat.** "Wat" names like WatIAM and WatCard are university systems. Put "Not affiliated with or endorsed by the University of Waterloo" in the footer and on the About page. Don't use UW logos, colours, or crest-like marks.

**Before committing:** check the `.app`/`.ca`/`.com` domains and the GitHub and Instagram handles for the pick, and search CIPO/USPTO for live marks. None of these were checked for this doc.

## Scope

V1 is Waterloo-only in what it assumes, but the data model stays general so other schools are a config change later.

**Primary user:** a Waterloo undergrad (start with SYDE and Engineering) taking 5–7 courses a term, on a phone mid-term and a laptop at setup.

| Area | In V1 | Out of V1 (later) |
| --- | --- | --- |
| Terms | Multiple terms; one active; archive; optional cumulative average | Transcript import |
| Course setup | Manual builder; Outline HTML file import; paste-text import (heuristic) | Chrome extension; PDF/image AI parsing |
| Grade rules | Weighted components, sub-items, drop lowest N / best N of M, replace-if-higher, pass requirements, bonus | Curves, scaling, letter-grade schemes |
| Targets | Course target solver; term-average target solver; benchmark ladders | Program-level promotion rules engine |
| Sharing | Structure-only share code/link | Public course library + search |
| Storage | IndexedDB on device; JSON export/import | Accounts, cloud sync |
| Platforms | Responsive web + installable PWA | Native apps |

**Waterloo assumptions (all editable in Settings)**

- Grades are percentages from 0 to 100. Bonus can push a component above 100, but a course grade is capped at 100 for display.
- Term average = credit-unit-weighted mean of course grades. Default unit = 0.50; allowed values are 0.25, 0.50, 0.75 and 1.00, plus custom. Courses can be excluded (e.g. CR/NCR, PD courses).
- Pass = 50% per course. Pass requirements inside a course (e.g. "must get ≥ 50% on the weighted exam average") are modelled as rules.
- 4.0 GPA view is **unofficial**, because Waterloo doesn't publish an official 4.0 conversion. Ship an editable default table (90–100 = 4.0, 85–89 = 3.9, 80–84 = 3.7, 77–79 = 3.3, 73–76 = 3.0, 70–72 = 2.7, 67–69 = 2.3, 63–66 = 2.0, 60–62 = 1.7, 57–59 = 1.3, 53–56 = 1.0, 50–52 = 0.7, < 50 = 0.0) labelled "approximate, varies by grad school".
- Default benchmark ladder: 60 / 70 / 75 / 80 / 85 / 90, editable per course and per term.

## Outline source findings

The Outline page has a fixed, machine-readable assessment table, so V1 can import top-level weights with plain DOM parsing and no AI. The catch: sub-item counts and grading rules live in free-text prose, and the page footer forbids republishing outline content in public apps. Findings come from the MSE 311 Spring 2025 offline copy (`outline.uwaterloo.ca/viewer/view/nn7ek2`).

**What parses reliably (structured HTML)**

| Field | Selector | Example value |
| --- | --- | --- |
| Course code(s) | `header.outline-title .outline-courses` | MSE 311 |
| Term | `.outline-term` | Spring 2025 |
| Title | `.outline-title-full` | Organizational Design and Technology |
| Section | `.outline-sections` | Section 001 |
| Assessment table | `h2#assessments_amp_activities` → next `.multitable-container table.multitable` | 4 rows |
| Table columns | `thead th`: Component / Activity, Date or Due Date, Location / Submission Method, Weight (%) | Locate columns by header text, never by index |
| Original URL | `#local-copy-info a[href*="outline.uwaterloo.ca/viewer/view/"]` | Gives a stable outline ID (`nn7ek2`) |

**What does NOT parse reliably (prose in `.html-block` after the table)**

- **Sub-item counts and per-item weights**, e.g. "Module Reflections (4% x 5 = 20%)". The table only says 20%.
- **Best-N-of-M rules**, e.g. "complete at least 5 out of 7 … the highest 5 scores will be counted".
- **Bonus marks**, e.g. bonus points for valuable questions, with no weight given.
- **Individual adjustments**, e.g. the team project grade scaled by peer evaluation.
- **Ungraded items**, e.g. a "proposal is not graded" that still appears in the class plan.
- **Weight text variants:** "20%", "20", "10% x 2", "10-20%", "TBD", and multiple rows summing to more or less than 100.

**Import strategy:** the parser takes structure from the table and *suggests* rules from prose with regex hints. Patterns include `(\d+(?:\.\d+)?)%\s*[x×]\s*(\d+)`, `highest (\d+)`, `best (\d+) of (\d+)`, `at least (\d+) out of (\d+)` and `bonus`. Each hint shows as a pre-filled, un-applied suggestion on the review screen with the source sentence quoted. The user confirms every rule. Nothing from prose is applied silently.

**Legal constraint (from the page footer):** outline content is for personal and academic use by authorized users, and republishing or distributing it through unauthorized platforms or public-facing applications is not permitted. Consequences for WatIf:

1. Parsing happens **in the user's browser**, on a file the user downloaded with their own WatIAM access. The raw HTML is never uploaded or stored; only the extracted structure is kept, on-device.
2. **No server-side scraping**, and no hosting of outline files or text.
3. Structure sharing (V1) is person-to-person and contains only component names, weights and rules, never descriptions or prose. A **public searchable library (V3) needs written permission** from the Outline team (OutlineSupport@uwaterloo.ca) or the Registrar before launch.

The offline-copy banner on the page says it "can be shared, archived, or embedded". That conflicts with the footer, so treat the stricter footer as binding.

## Tech stack and repo structure

Use TypeScript end to end in V1, and don't add a language just for the resume. An unjustified second language in a client-only app reads as padding to anyone who reviews the repo. What impresses is architecture: a pure, property-tested calculation engine and a parser package that the V2 extension reuses unchanged. If you want a second language, its honest home is the V4 backend: Go or Python (FastAPI) for the AI-parsing proxy and sync. Decide then.

| Layer | Choice | Why |
| --- | --- | --- |
| Monorepo | pnpm workspaces | Engine + parser shared by web now and extension in V2 |
| App | Vite + React + TypeScript (`strict`, `noUncheckedIndexedAccess`) | You know it; fast builds; static output |
| Routing | React Router | Small, standard |
| State | Zustand | Minimal boilerplate; easy to persist |
| Storage | Dexie (IndexedDB) | Structured, async, survives reloads, larger than localStorage |
| Validation | Zod | Validates imports, share codes and backups; one schema source of truth |
| UI | Tailwind CSS + shadcn/ui (Radix) | Accessible primitives, quick mobile-first layouts |
| Share codes | lz-string (compress) + base64url | Short URL-safe structure links with no server |
| PWA | vite-plugin-pwa | Installable, offline after first load |
| Unit tests | Vitest + fast-check (property-based) | Proves solver invariants, which is the resume talking point |
| E2E | Playwright (mobile + desktop viewports) | Guards key flows |
| Hosting | Cloudflare Pages (or Vercel) | Free static hosting, preview deploys per PR |
| CI | GitHub Actions: typecheck, lint, test, build | Green badge on the README |
| Analytics | Plausible or none | Cookieless; no personal data; skip if unsure |

**Repo layout**

```text
watif/
├─ apps/
│  └─ web/                 # React PWA
│     ├─ src/routes/       # Term, Course, Import, Settings, Share
│     ├─ src/components/
│     ├─ src/store/        # Zustand slices
│     └─ src/db/           # Dexie schema + migrations
├─ packages/
│  ├─ engine/              # pure TS, zero runtime deps: grade math + solvers
│  │  ├─ src/
│  │  └─ test/             # unit + property tests, golden fixtures
│  ├─ outline-parser/      # HTML → CourseDraft; DOM-only, no network
│  │  └─ fixtures/          # anonymised sample outlines (never committed raw)
│  └─ schema/              # Zod schemas + inferred TS types, share-code codec
├─ e2e/                    # Playwright
├─ CLAUDE.md
└─ docs/PRD.md             # export of this doc
```

**Fixture note:** don't commit real outline HTML to a public repo, for the legal reason in the findings section. Commit synthetic fixtures that mimic the DOM structure, and keep real files in a git-ignored `fixtures/private/` for local testing.

## Data model

All entities live in `packages/schema` as Zod schemas, with TS types inferred from them. Every persisted root carries `schemaVersion` so Dexie migrations and backup imports can upgrade old data. Percentages are stored as numbers from 0 to 100, never as fractions.

```ts
type ID = string;            // nanoid
type Percent = number;       // 0..100 (bonus items may exceed 100)

interface Term {
  id: ID; schemaVersion: 1;
  name: string;              // "Fall 2026"
  season: 'Fall' | 'Winter' | 'Spring'; year: number;
  status: 'active' | 'archived';
  courseOrder: ID[];
  target?: Percent;          // term-average goal
  benchmarks: Percent[];     // e.g. [70, 75, 80, 85]
  lockedCourses: Record<ID, Percent>; // term solver: course pinned at a final grade
  createdAt: string; updatedAt: string;
}

interface Course {
  id: ID; termId: ID; schemaVersion: 1;
  code: string;              // "SYDE 292"
  title?: string; section?: string;
  units: number;             // 0.5 default
  includeInAverage: boolean; // false for CR/NCR, PD
  target?: Percent; benchmarks?: Percent[]; // falls back to Settings
  assumption: AssumptionPolicy;
  components: Component[];
  rules: Rule[];
  source: { kind: 'manual' | 'outline-html' | 'paste' | 'share'; outlineId?: string; importedAt?: string };
}

interface Component {
  id: ID; name: string;
  weight: Percent;           // share of course grade, e.g. 20
  kind: 'assignment' | 'quiz' | 'lab' | 'midterm' | 'final' | 'project' | 'participation' | 'other';
  isBonus: boolean;          // adds on top; not in the 100% denominator
  dueDate?: string;
  items: Item[];             // >= 1; a single-item component = one score
  itemWeighting: 'equal' | 'custom';
}

interface Item {
  id: ID; name: string;
  relWeight?: number;        // used when itemWeighting = 'custom'
  status: 'pending' | 'graded' | 'excused';
  score?: { earned: number; possible: number }; // display as % ; allow direct % entry (possible = 100)
  assumedOverride?: Percent; // per-item what-if
}

type AssumptionPolicy =
  | { mode: 'courseAverage'; fallback: Percent }   // default; fallback 75 when nothing graded
  | { mode: 'fixed'; value: Percent };

type Rule =
  | { type: 'bestOf'; componentId: ID; keep: number }                 // drop lowest (n - keep)
  | { type: 'replaceIfHigher'; target: ID; source: ID }               // final replaces midterm
  | { type: 'passRequirement'; componentIds: ID[]; minPercent: Percent;
      consequence: { kind: 'capAt'; value: Percent } | { kind: 'minOfCalcAndGroup' } }
  | { type: 'weightTransfer'; from: ID; to: ID[] };                  // excused midterm -> final

interface Settings {
  defaultUnits: number; defaultBenchmarks: Percent[];
  defaultAssumption: AssumptionPolicy;
  gpaTable: { min: Percent; gpa: number }[]; showGpa: boolean;
  decimals: 1 | 2; theme: 'system' | 'light' | 'dark';
}

// Share payload = Course minus ids, scores, statuses, overrides, target, notes
interface CourseStructureShare {
  v: 1; code: string; title?: string; term?: string; units: number;
  components: { name: string; weight: Percent; kind: Component['kind']; isBonus: boolean;
                itemCount: number; itemNames?: string[] }[];
  rules: Rule[];            // ids rewritten to component indexes
}
```

**Invariants (validated on save):** non-bonus weights sum to 100 ± 0.01, or the course shows a blocking warning with the exact gap. `bestOf.keep` is between 1 and the item count. Rule ids must reference existing components. Scores must have `possible > 0` and `earned ≥ 0`.

## Calculation engine

`packages/engine` is a pure, deterministic library: no React, no I/O, no `Date.now()`. Every public function takes plain data and returns plain data. It computes three numbers per course and solves targets by bisection, which stays correct even with max/min rules that break a closed-form formula.

**Effective item weight.** In component *c* with weight W, the excused items are removed and the rest renormalised. For `bestOf` with *k* kept items, each counted item weighs W/k.

```latex
w_i = W_c \cdot \frac{r_i}{\sum_{j \in c,\ \text{not excused}} r_j} \qquad (r_i = 1 \text{ when equal weighting})
```

**The three course numbers**

| Output | Definition | UI label |
| --- | --- | --- |
| Current average | Σ wᵢ·pᵢ / Σ wᵢ over graded items only | "Current: 82.4%" |
| Locked-in | Σ wᵢ·pᵢ / 100 over graded items, i.e. the worst case if you score 0 on everything left | "Secured: 41.2 / 100" |
| Projected | All items, with pending items at their assumed value, after rules | "Projected: 79.8%" |

Assumed value for a pending item: `assumedOverride`, else the policy. `courseAverage` uses the current average, or `fallback` (75) when nothing is graded; `fixed` uses its value.

**Rule pipeline (fixed order; each step is a pure function):**

1. `weightTransfer` and excused items: move weight before anything is scored.
2. Item scores: graded `pᵢ`, pending items at the assumed value or the solver's `x`.
3. `bestOf`: keep the top *k* values per component. In the current-average view, drop only once graded count > *k*.
4. Component percents, then `replaceIfHigher`: target := max(target, source), at component level.
5. Weighted sum of non-bonus components, plus bonus components (weight × percent / 100, on top).
6. `passRequirement`: if the group's weighted average is below the minimum, apply the consequence: `capAt` gives min(grade, cap); `minOfCalcAndGroup` gives min(grade, group average).
7. Clamp to \[0, 100\] for display only. Raw values go to the solvers.

**Course target solver.** Inputs: target T and a free set F of pending items (default: all pending; the user can switch to "final only" or pin items). Define f(x) = projected grade with every item in F at x. Every rule above is monotone non-decreasing in x, so f is too, and bisection on x in \[0, 100\] to 0.001 is exact enough.

| Result status | Condition | UI copy |
| --- | --- | --- |
| `secured` | f(0) ≥ T | "Locked in, even with 0 on everything left." |
| `achievable` | f(0) < T ≤ f(100) | "Need 71.3% on each remaining item." |
| `impossible` | f(100) < T | "Out of reach. Max possible is 73.9%." |
| `noRemaining` | F empty | "Course complete: 81.2%." |

Required scores round **up** (ceil to the display decimals), so following the advice always meets the target. For the plain linear case (no rules), tests cross-check bisection against the closed form:

```latex
x = 100 \cdot \frac{T - E - A}{W_F}
```

Here E = points earned, A = points from pinned/assumed items outside F, and W\_F = total weight of F.

**Term-average solver.** Term average = Σ uₖgₖ / Σ uₖ over included courses. Courses with no remaining work, or locked by the user, are fixed. Two modes:

- **Uniform item score (default):** one x applied to every free pending item in every unlocked course. f(x) = term average, solved by bisection with the same four statuses. Output: "Score 76.2% on everything left this term."
- **Uniform course grade:** y = (T·U − Σ locked u·g) / U\_free. The engine then runs the course solver with target y on each unlocked course, giving "Each remaining course needs 78% → SYDE 292 needs 74% on the final …". Any course that returns `impossible` is flagged, and the user can lock or re-pin courses.

**Benchmark ladder:** for each benchmark value, run the solver and show a row: target · status · required score. Course and term both get one.

**Edge cases the engine must handle (each one is a named test)**

- Weights not summing to 100: compute anyway, but surface `weightGap` to the UI.
- Zero-weight components; components with all items excused; `bestOf` with fewer items than *k* remaining.
- Bonus-only course grade above 100 (clamped in display).
- Assumption mode `courseAverage` while the solver is varying x: assumed items outside F use the current average, which doesn't change with x.
- Pass requirement making the target unreachable even at 100 elsewhere.
- Floating point: compare with ε = 1e-9. Never round intermediates.

## Outline import

V1 gets an outline in with no extension and no server. The student saves the outline page as HTML from their own logged-in session and drops the file into WatIf, which parses it in the browser. `packages/outline-parser` exposes one function, reused unchanged by the V2 extension on the live DOM:

```ts
parseOutline(doc: Document): ParseResult
// ParseResult = { draft: CourseDraft; hints: RuleHint[]; warnings: ParseWarning[]; confidence: 'high' | 'medium' | 'low' }
```

**Import paths in V1**

1. **Outline HTML file** (primary): file picker or drag-drop, `.html`/`.htm`, max 5 MB, multiple files at once (one per course).
2. **Paste text** (fallback): paste the assessment table copied from any outline or PDF. Lines are split on tabs or 2+ spaces, then the same weight and kind heuristics run.
3. **Share code/link** from a classmate (structure only).
4. **Manual builder** (always available; also the editor for every other path).

**Parser rules**

- Parse with `new DOMParser().parseFromString(text, 'text/html')`, which never executes scripts. Never inject the file into the live page.
- Find the assessments heading by id `assessments_amp_activities`; fall back to any `h2` whose text matches `/assessment/i`. Take the first `table.multitable` after it, before the next `h2`.
- Map columns by header text: `/component|activity/i` → name, `/weight/i` → weight, `/date/i` → due. A missing weight column → confidence `low`.
- Weight text: `"20%"` and `"20"` → 20; `"10% x 2"` → 20 with 2 items; a range `"10-20%"` → midpoint + warning; `"TBD"`/empty → 0 + warning.
- Kind from name keywords: final, midterm/test, quiz, lab, assignment/problem set, project/report, participation/discussion/commentary → the matching kind; else `other`.
- Rule hints from the `.html-block` prose that follows the table (patterns in the findings section). Each hint carries `componentGuess`, a suggested rule, and the quoted source sentence (max 200 characters).
- Confidence is `high` when the table is found, every row has a numeric weight and the sum is 100 ± 0.5. `medium` when the sum is off or there are warnings. `low` when the table is missing.

**Worked example: MSE 311 Spring 2025 → draft**

| Component | Weight | Kind | Items (from hint) | Suggested rule |
| --- | --- | --- | --- | --- |
| Module Reflections | 20 | other | 7 | bestOf keep 5 ("highest 5 scores will be counted") |
| Module Commentaries | 30 | other | 7 | bestOf keep 5 |
| Case Analyses | 20 | assignment | 2 | none |
| Final Team Project | 30 | project | 1 | none; warning: peer-evaluation adjustment not modelled |

The parser also catches a mismatch: the commentary prose says "6% x 5 = 30%" but later says "(4% each)" plus 2% for responses. It flags this as a warning for the user, and is an example of why every hint needs confirmation.

**Review screen (required before save):** an editable table of components with weight total live-summed, item counts and kinds. Hints are listed as toggles, off by default, with their quoted sentence. Warnings appear at the top in amber. The save button is disabled until non-bonus weights total 100 or the user ticks "save anyway".

## Screens and UX flows

The app has seven screens, designed phone-first: one column under 640 px, a bottom tab bar (Term · Add · Settings), and a side-by-side course list and detail on desktop. Grade entry must take two taps or fewer from the term dashboard.

| Screen | Route | Purpose | Key elements |
| --- | --- | --- | --- |
| Welcome / empty | `/` | First run | Create term (season + year prefilled from date); privacy line "Your grades stay on this device"; restore-from-backup link |
| Term dashboard | `/t/:termId` | Home | Term projected average (big number) + current + unit total; target chip; course cards (code, projected %, current %, progress bar of graded weight, status dot: on track / at risk / impossible) |
| Course detail | `/t/:termId/c/:courseId` | Enter grades, see math | Header with current / secured / projected; components accordion → items with inline score entry (`45/50` or `90%`); per-item assumption override; rules listed in plain English; benchmark ladder |
| Target sheet | modal on course or term | Solve | Target input; free-set picker (all remaining / final only / custom); status + required score; ladder table; "what if" slider that previews projected grade live |
| Add course | `/t/:termId/add` | Import hub | Four cards: Outline HTML file (with a 3-step how-to), Paste text, Share code, Build manually |
| Import review | `/t/:termId/add/review` | Confirm parsed draft | Editable component table, weight sum, hints toggles with quotes, warnings, units field, save |
| Settings & data | `/settings` | Defaults, backup | Default units, benchmarks, assumption policy, GPA table editor + toggle, decimals, theme; Export JSON / Import JSON / Delete all data; About + non-affiliation note |

**Core flows**

1. **First setup:** Welcome → create "Winter 2027" → Add course → Outline HTML × 5 files → review each → dashboard. Target: under 3 minutes.
2. **Enter a grade:** dashboard → tap course → tap item → type `38/45` → projected and term numbers update instantly with a 300 ms highlight on what changed.
3. **"What do I need on the final?":** course detail → Target → enter 75 → free set "final only" → "Need 68.4% on the Final Exam". The ladder shows the 70/80/85 rows beneath.
4. **Term goal:** dashboard → target chip → 82 → "Score 79.1% on everything left". Toggle to uniform course grade to see a per-course breakdown; lock a course you've given up on at its projection and re-solve.
5. **Share structure:** course menu → Share structure → copy link `watif.app/s#<code>`. The classmate opens it → preview of components and rules (no grades exist in the payload) → Add to my term.
6. **Backup / new phone:** Settings → Export → `watif-backup-2026-12-01.json` → on the new device, Welcome → Restore.

**Interaction details**

- Score input accepts `38/45`, `84`, `84%` or `8.4/10`. Show the parsed value inline before commit. Use `inputmode="decimal"`.
- Assumed values render in grey italics with a dotted underline. Graded values render solid. Never let users confuse the two.
- Every derived number has an ⓘ tap target that opens "How this is calculated", showing the formula with their numbers filled in. This builds trust and makes math bugs visible.
- Empty, error and impossible states each have written copy (see the solver statuses). No blank screens.
- Accessibility: WCAG 2.1 AA contrast; full keyboard entry; status never shown by colour alone.

## Privacy, storage and legal

WatIf has no backend in V1, so there is no user data to leak. That claim must stay literally true, and it's enforced in code review and CI, not just stated on the landing page.

**Privacy guarantees (each one is a checkable requirement)**

- No network requests carry user data. CI runs a Playwright test that records all requests during a full session and fails on any request other than same-origin static assets (plus the analytics endpoint, if enabled, with no payload beyond a page path).
- Share codes live in the URL **fragment** (`/s#…`), which browsers never send to the server. Payloads contain structure only, enforced by the `CourseStructureShare` Zod schema, which has no score fields.
- Uploaded outline files are read with `FileReader`, parsed, and dropped. The raw HTML is never persisted.
- No third-party scripts, fonts or CDNs; everything is self-hosted. A strict Content-Security-Policy (`default-src 'self'`) is set in the Cloudflare `_headers` file.
- "Delete all data" wipes IndexedDB and the service worker caches in one action, with a typed confirmation.

**Storage risks and mitigations**

| Risk | Mitigation |
| --- | --- |
| Browser evicts site data (Safari on iOS can clear storage for sites not used for a while) | Call `navigator.storage.persist()`; nudge install-as-PWA after the first term is set up; show a "last backup" age and remind after 14 days |
| User switches phone or browser | JSON export/import; restore from the Welcome screen |
| Schema changes break old data | `schemaVersion` + Dexie migrations; backup import runs the same migrations; migration tests use old fixtures |
| Corrupt or hostile import file | Zod-validate every import; reject with a precise error; never `eval` or inject HTML |

**Legal and trust**

- Footer and About: "Not affiliated with or endorsed by the University of Waterloo. WatIf estimates; your instructor's grading is final."
- Respect the Outline footer restriction: parse locally, store structure only, no public outline library without written permission (see findings).
- Publish a one-page privacy policy in plain language: what's stored (on your device only), what's not collected (everything), and analytics (if any).
- Open-source licence: MIT. It's good for the resume, and lets classmates verify the privacy claim themselves.

## Testing and acceptance criteria

The engine is test-first: these golden cases go into `packages/engine/test/golden.test.ts` before any solver code exists. Each one was hand-checked. Required scores are ceiled to 1 decimal.

| # | Setup | Target | Expected |
| --- | --- | --- | --- |
| G1 | A1 20% = 80; Midterm 30% = 70; Final 50% pending | 75 | `achievable`, need **76.0** on Final; current 74.0; secured 37.0 |
| G2 | Quizzes 20%, 5 items, bestOf keep 4: 60, 70, 80, 90, 100; Final 80% pending | 80 | Quiz component 85 → 17 pts; need **78.8** |
| G3 | Midterm 30% = 50; Final 70% pending; replaceIfHigher(Midterm ← Final) | 70 | need **70.0** (78.6 without the rule) |
| G4 | Assignments 40% = 100; Final 60% pending; passRequirement Final ≥ 50 else capAt 46 | 50 | need **50.0** (linear answer 16.7 is wrong) |
| G5 | A 50% = 40; Final 50% pending | 75 | `impossible`, max possible **70.0** |
| G6 | A 60% = 100; Final 40% pending | 55 | `secured` (60.0 with 0 on Final) |
| G7 | Term: Course A 0.5 units locked at 80; Course B 0.5 units, Midterm 40% = 60, Final 60% pending | term 75 | Course B needs 70 → need **76.7** on B's Final |
| G8 | Exam 100% pending; Bonus component 5% = 100 | 80 | need **75.0** |

**Property tests (fast-check, 1,000 runs each)**

- Raising any pending item's value never lowers the projected course or term grade (monotonicity).
- For an `achievable` result x: f(x) ≥ T and f(x − 0.1) < T.
- For no-rule courses, bisection equals the closed form within 0.001.
- Item order inside a component never changes any output.
- `decode(encode(structure))` is deep-equal to the structure, and the encoded payload never contains a score.
- Export → import → export is byte-identical apart from the timestamp.

**Parser tests:** synthetic fixtures for clean 100% tables, `x N` weights, ranges, TBD, a missing weight column, a missing table, multiple tables, and non-English characters. Confidence levels are asserted for each. Real outlines are tested locally from `fixtures/private/`.

**E2E (Playwright, iPhone 13 and desktop Chrome):** flows 1–6 from the screens section, plus the network-silence test from the privacy section.

**V1 acceptance checklist**

- [ ] All golden, property and parser tests pass in CI
- [ ] Create a term, add 5 courses via Outline HTML, enter 10 grades and solve a term target, all on a phone, in under 5 minutes
- [ ] Every derived number has a working "How this is calculated" panel
- [ ] Network-silence E2E passes; CSP header present in production
- [ ] Works offline after first load; installable on iOS Safari and Android Chrome
- [ ] Recalculation under 16 ms for 8 courses × 50 items on a mid-range phone
- [ ] Lighthouse: Performance, Accessibility, Best Practices, PWA all ≥ 90; JS bundle under 250 KB gzipped
- [ ] Backup export/import round-trips; Delete all data verified empty
- [ ] 3 classmates have each imported your Winter 2027 outlines and confirmed the weights match the PDFs

## Claude Code build plan

Build V1 in eight milestones, roughly 10–14 focused days. Run one milestone per Claude Code session: start in plan mode, approve the plan, let it write tests first, then code; commit when CI is green, then `/clear`. Export this doc to Markdown as `docs/PRD.md` so every session can read it.

| # | Milestone | Done when | Effort |
| --- | --- | --- | --- |
| M0 | Scaffold: pnpm monorepo, Vite React TS app, packages, Tailwind + shadcn, Vitest, Playwright, ESLint/Prettier, GitHub Actions, Cloudflare Pages preview | CI green on an empty app; preview URL live | 0.5 day |
| M1 | `schema`: Zod schemas, types, share-code codec, backup format | Round-trip property tests pass | 1 day |
| M2 | `engine`: effective weights, three course numbers, rule pipeline | G1, G2, G3, G4, G8 current/projected values pass | 2 days |
| M3 | `engine`: course + term solvers, ladder, statuses | All golden + property tests pass | 1.5 days |
| M4 | Web: Dexie + store, Term dashboard, Course detail, manual builder, grade entry | Flows 1 (manual), 2, 3 work end-to-end | 3 days |
| M5 | `outline-parser` + Add course hub + Import review + paste import | Synthetic fixtures pass; real MSE 311 file imports at `medium` with correct hints | 2 days |
| M6 | Term target sheet, share links, Settings, backup/restore, GPA view | Flows 4–6 pass | 1.5 days |
| M7 | PWA, CSP, network-silence test, a11y pass, Lighthouse, privacy page, README with GIF | Acceptance checklist complete | 1.5 days |

**`CLAUDE.md` (commit at repo root)**

```markdown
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
```

**Kickoff prompt for the first session (M0 + M1)**

```text
Read docs/PRD.md and CLAUDE.md fully. We are building WatIf V1.
Start in plan mode. Plan milestones M0 and M1 only:
M0 — scaffold the pnpm monorepo exactly as in the "Tech stack and repo structure" section, with CI (typecheck, lint, test, build) and a Cloudflare Pages-ready static build.
M1 — implement packages/schema: Zod schemas for every type in the "Data model" section, inferred TS types, the CourseStructureShare codec (lz-string + base64url, URL fragment), and the backup file format with schemaVersion.
Write the round-trip property tests from the "Testing" section before the codec.
List every file you will create, the commands you will run, and any decision the PRD leaves open. Wait for my approval before writing code.
```

In later sessions, reuse the same pattern: "Read docs/PRD.md and CLAUDE.md. Plan milestone M*n* only …" and paste the milestone's "Done when" line as the success criterion.

## Roadmap and open questions

After V1, the order is extension, then library, then AI. Each phase has a gate it must pass before the next one starts.

| Phase | Scope | Gate to start |
| --- | --- | --- |
| V2 | Chrome extension (Manifest V3): "Import to WatIf" button on outline.uwaterloo.ca pages, reusing `outline-parser` on the live DOM. Hands off via a URL-fragment link to the web app, so no extension↔site storage sharing is needed. Optional LEARN grades-page reader | V1 acceptance done; 50+ active users |
| V3 | Shared course-structure library + search/add, structure only, user-contributed, with moderation | **Written permission** from Outline team or Registrar; needs a backend (first server code) |
| V4 | AI parsing for PDF/image outlines and grade screenshots via a server proxy with per-user rate limits; optional accounts + encrypted sync; the backend is where Go or Python earns its place | Demonstrated demand for non-Waterloo or non-Outline courses; cost model per parse |
| Later | Other schools (config-driven grade scales), program promotion rules (e.g. Engineering term-average standing), Waterloo Works/LEARN integrations | Traction beyond Waterloo |

**Open questions (defaults chosen; change any)**

- [ ] Name: WatIf is the default. Confirm, or pick another after checking domain and handle availability.
- [ ] Outline download path: confirm the exact button or menu that produces the offline HTML copy, so the in-app 3-step how-to is accurate. Ctrl/Cmd+S on the outline page is the assumed fallback.
- [ ] Commentaries ambiguity (6% × 5 vs 4% + 2%): does WatIf need sub-items with mixed weights inside one component (`itemWeighting: 'custom'` covers it), or is one score per commentary enough?
- [ ] Analytics: Plausible (cookieless, paid) vs none for V1.
- [ ] Should the term average exclude courses with no graded work yet (current view), or include them at their assumption (projected view only)? Default: exclude from current, include in projected.
- [ ] Peer-evaluation adjustments (like MSE 311's team project): leave as a manual score override in V1? Default: yes.
