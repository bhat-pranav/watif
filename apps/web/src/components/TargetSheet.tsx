import { courseLadder, projectWithFreeSet, solveCourse, type FreeSet } from '@watif/engine';
import type { Course, Settings } from '@watif/schema';
import { useState } from 'react';
import { pct, solveCopy } from '../lib/format';
import { useStore } from '../store';
import { Flash } from './Flash';

export function TargetSheet({ course, settings }: { course: Course; settings: Settings }) {
  const setCourseTarget = useStore((s) => s.setCourseTarget);
  const [text, setText] = useState(course.target === undefined ? '' : String(course.target));
  const [freeKind, setFreeKind] = useState<'allPending' | 'finalOnly'>('allPending');
  const [whatIf, setWhatIf] = useState(70);

  const target = text.trim() === '' ? NaN : Number(text);
  const valid = Number.isFinite(target) && target >= 0 && target <= 100;
  const free: FreeSet = { kind: freeKind };
  const d = settings.decimals;
  const result = valid ? solveCourse(course, { target, free, decimals: d }) : null;
  const benchmarks = course.benchmarks ?? settings.defaultBenchmarks;
  const ladder = courseLadder(course, benchmarks, { free, decimals: d });
  const freeIds = new Set(result?.freeItemIds ?? ladder[0]?.result.freeItemIds ?? []);
  const finals = course.components.filter((k) => k.kind === 'final').map((k) => k.name);
  const scope =
    freeKind === 'finalOnly' ? `the ${finals.join(' and ') || 'final'}` : 'each remaining item';
  const noFinal = freeKind === 'finalOnly' && freeIds.size === 0;

  return (
    <section aria-label="Target" className="rounded-lg border border-neutral-200 p-4">
      <h2 className="font-semibold">What do I need?</h2>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        <label className="flex flex-col text-sm">
          Target (%)
          <input
            inputMode="decimal"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => void setCourseTarget(course.id, valid ? target : null)}
            className="w-24 rounded border border-neutral-300 p-2 text-base"
          />
        </label>
        <fieldset className="flex gap-3 text-sm">
          <legend className="sr-only">Which remaining work</legend>
          <label className="flex items-center gap-1">
            <input
              type="radio"
              name="free"
              checked={freeKind === 'allPending'}
              onChange={() => setFreeKind('allPending')}
            />
            All remaining
          </label>
          <label className="flex items-center gap-1">
            <input
              type="radio"
              name="free"
              checked={freeKind === 'finalOnly'}
              onChange={() => setFreeKind('finalOnly')}
            />
            Final only
          </label>
        </fieldset>
      </div>

      <p role="status" className="mt-3 text-lg font-medium">
        {!valid
          ? 'Enter a target between 0 and 100.'
          : noFinal
            ? 'No pending item is marked as a final.'
            : result
              ? solveCopy(result, d, scope)
              : ''}
      </p>

      <table className="mt-3 w-full text-sm">
        <caption className="sr-only">Benchmark ladder</caption>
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
              <td>
                {row.result.status === 'achievable'
                  ? `Need ${row.result.required.toFixed(d)}%`
                  : row.result.status === 'secured'
                    ? 'Secured'
                    : row.result.status === 'impossible'
                      ? 'Out of reach'
                      : 'Complete'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {freeIds.size > 0 && (
        <label className="mt-3 flex flex-col gap-1 text-sm">
          What if I score {whatIf}% on {scope}?
          <input
            type="range"
            min={0}
            max={100}
            value={whatIf}
            onChange={(e) => setWhatIf(Number(e.target.value))}
          />
          <span>
            Projected grade:{' '}
            <Flash
              text={pct(projectWithFreeSet(course, freeIds, whatIf), d)}
              className="font-semibold"
            />
          </span>
        </label>
      )}
    </section>
  );
}
