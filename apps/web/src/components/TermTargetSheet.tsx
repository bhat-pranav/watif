import {
  solveTerm,
  termLadder,
  type SolveOutcome,
  type TermSolveMode,
  type TermSolveResult,
} from '@watif/engine';
import type { Course, Settings, Term } from '@watif/schema';
import { useState } from 'react';
import { pct, solveCopy } from '../lib/format';
import { useStore } from '../store';

type Decimals = Settings['decimals'];

const ROLE_LABEL = {
  excluded: 'not in average',
  locked: 'locked',
  complete: 'complete',
  free: 'open',
} as const;

function outcomeLabel(r: SolveOutcome, d: Decimals): string {
  switch (r.status) {
    case 'achievable':
      return `Need ${r.required.toFixed(d)}%`;
    case 'secured':
      return 'Secured';
    case 'impossible':
      return 'Out of reach';
    case 'noRemaining':
      return 'Complete';
  }
}

function ladderLabel(r: TermSolveResult, d: Decimals): string {
  if (r.mode === 'uniformItem') return r.outcome ? outcomeLabel(r.outcome, d) : '—';
  switch (r.status) {
    case 'achievable':
      return `Each course ${r.requiredCourseGradeDisplay?.toFixed(d)}%`;
    case 'secured':
      return 'Secured';
    case 'impossible':
      return 'Out of reach';
    case 'noRemaining':
      return 'Complete';
  }
}

function headline(r: TermSolveResult, d: Decimals, code: (id: string) => string): string {
  if (r.mode === 'uniformItem') {
    if (!r.outcome) return 'Add a course that counts toward the average.';
    if (r.outcome.status === 'noRemaining') {
      return `Term complete: ${pct(r.outcome.grade, d)}.`;
    }
    return solveCopy(r.outcome, d, 'everything left this term');
  }
  switch (r.status) {
    case 'secured':
      return 'Locked in, even with 0 on everything left.';
    case 'achievable':
      return `Each open course needs ${r.requiredCourseGradeDisplay?.toFixed(d)}%.`;
    case 'impossible':
      return `Out of reach: ${r.impossibleCourseIds.map(code).join(', ')} cannot get there. Lock a course you have given up on and solve again.`;
    case 'noRemaining':
      return `Every course is complete or locked: term average ${pct(r.termAverage, d)}.`;
  }
}

export function TermTargetSheet({
  term,
  courses,
  settings,
}: {
  term: Term;
  courses: readonly Course[];
  settings: Settings;
}) {
  const setTermTarget = useStore((s) => s.setTermTarget);
  const lockCourse = useStore((s) => s.lockCourse);
  const [text, setText] = useState(term.target === undefined ? '' : String(term.target));
  const [mode, setMode] = useState<TermSolveMode>('uniformItem');

  const d = settings.decimals;
  const target = text.trim() === '' ? NaN : Number(text);
  const valid = Number.isFinite(target) && target >= 0 && target <= 100;
  const code = (id: string) => courses.find((c) => c.id === id)?.code ?? 'a course';

  const base = { courses, lockedCourses: term.lockedCourses, decimals: d, mode };
  const result = valid ? solveTerm({ ...base, target }) : null;
  const benchmarks = term.benchmarks.length > 0 ? term.benchmarks : settings.defaultBenchmarks;
  const ladder = termLadder(base, benchmarks);
  const roles = (result ?? solveTerm({ ...base, target: 0 })).courses;

  return (
    <section aria-label="Term target" className="rounded-lg border border-neutral-200 p-4">
      <h2 className="font-semibold">What do I need this term?</h2>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        <label className="flex flex-col text-sm">
          Term target (%)
          <input
            inputMode="decimal"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => void setTermTarget(term.id, valid ? target : null)}
            className="w-24 rounded border border-neutral-300 p-2 text-base"
          />
        </label>
        <fieldset className="flex flex-col gap-1 text-sm">
          <legend className="sr-only">How to spread the work</legend>
          <label className="flex items-center gap-1">
            <input
              type="radio"
              name="term-mode"
              checked={mode === 'uniformItem'}
              onChange={() => setMode('uniformItem')}
            />
            Same score on every item
          </label>
          <label className="flex items-center gap-1">
            <input
              type="radio"
              name="term-mode"
              checked={mode === 'uniformCourse'}
              onChange={() => setMode('uniformCourse')}
            />
            Same grade in every course
          </label>
        </fieldset>
      </div>

      <p role="status" className="mt-3 text-lg font-medium">
        {!valid ? 'Enter a target between 0 and 100.' : result && headline(result, d, code)}
      </p>

      {result?.mode === 'uniformCourse' && result.results.length > 0 && (
        <ul aria-label="Per-course requirement" className="mt-2 text-sm">
          {result.results.map((r) => (
            <li key={r.courseId}>
              {code(r.courseId)}:{' '}
              {r.status === 'impossible'
                ? `✕ out of reach (max ${pct(r.max, d)})`
                : r.status === 'achievable'
                  ? `need ${r.required.toFixed(d)}% on each remaining item`
                  : r.status === 'secured'
                    ? 'locked in'
                    : 'complete'}
            </li>
          ))}
        </ul>
      )}

      <ul aria-label="Courses in the average" className="mt-3 divide-y divide-neutral-100 text-sm">
        {roles.map((e) => (
          <li key={e.courseId} className="flex items-center justify-between gap-2 py-2">
            <span>
              {code(e.courseId)} · {ROLE_LABEL[e.role]}
              {e.grade !== null && ` · ${pct(e.grade, d)}`}
            </span>
            {e.role === 'free' && e.grade !== null && (
              <button
                className="underline"
                aria-label={`Lock ${code(e.courseId)}`}
                onClick={() => void lockCourse(term.id, e.courseId, e.grade)}
              >
                Lock at {pct(e.grade, d)}
              </button>
            )}
            {e.role === 'locked' && (
              <button
                className="underline"
                aria-label={`Unlock ${code(e.courseId)}`}
                onClick={() => void lockCourse(term.id, e.courseId, null)}
              >
                Unlock
              </button>
            )}
          </li>
        ))}
      </ul>

      <table className="mt-3 w-full text-sm">
        <caption className="sr-only">Term benchmark ladder</caption>
        <thead>
          <tr className="text-left text-neutral-600">
            <th className="py-1">Target</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          {ladder.map((row) => (
            <tr key={row.target} className="border-t border-neutral-100">
              <td className="py-1">{row.target}%</td>
              <td>{ladderLabel(row.result, d)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
