import { evaluateCourse } from '@watif/engine';
import { courseInvariantIssues, type Course, type Settings } from '@watif/schema';
import { useNavigate, useParams } from 'react-router';
import { NotFound } from '../components/AppShell';
import { Flash } from '../components/Flash';
import { ScoreInput, scoreText } from '../components/ScoreInput';
import { TargetSheet } from '../components/TargetSheet';
import { pct } from '../lib/format';
import { useStore } from '../store';
import { assumedFor } from '../store/selectors';

function ruleText(course: Course, rule: Course['rules'][number]): string {
  const name = (id: string) => course.components.find((k) => k.id === id)?.name ?? 'a component';
  switch (rule.type) {
    case 'bestOf': {
      const n = course.components.find((k) => k.id === rule.componentId)?.items.length ?? 0;
      return `Only your best ${rule.keep} of ${n} in ${name(rule.componentId)} count.`;
    }
    case 'replaceIfHigher':
      return `${name(rule.source)} replaces ${name(rule.target)} if it is higher.`;
    case 'passRequirement':
      return `You must score at least ${rule.minPercent}% on ${rule.componentIds.map(name).join(', ')}.`;
    case 'weightTransfer':
      return `Weight of ${name(rule.from)} moves to ${rule.to.map(name).join(', ')}.`;
  }
}

function Stat({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <div className="text-xs text-neutral-600">{label}</div>
      <Flash text={text} className="text-lg font-bold" />
    </div>
  );
}

export function CourseDetail() {
  const { courseId } = useParams();
  const course = useStore((s) => (courseId ? s.courses[courseId] : undefined));
  const settings = useStore((s) => s.settings);
  if (!course) return <NotFound what="Course" />;
  return <CourseView course={course} settings={settings} />;
}

function CourseView({ course, settings }: { course: Course; settings: Settings }) {
  const { setItemScore, setItemExcused, setAssumedOverride, deleteCourse } = useStore.getState();
  const navigate = useNavigate();
  const d = settings.decimals;
  const ev = evaluateCourse(course);
  const issue = courseInvariantIssues(course)[0];

  return (
    <main className="flex flex-col gap-4 p-4">
      <header>
        <h1 className="text-lg font-semibold">
          {course.code}
          {course.title ? ` · ${course.title}` : ''}
        </h1>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <Stat label="Current" text={pct(ev.current, d)} />
          <Stat label="Secured" text={pct(ev.secured, d)} />
          <Stat label="Projected" text={pct(ev.projected, d)} />
        </div>
      </header>

      {issue && (
        <p role="alert" className="rounded bg-amber-100 p-3 text-sm text-amber-950">
          ⚠ {issue.message}.
        </p>
      )}

      {course.components.map((k) => {
        const bd = ev.components.find((b) => b.componentId === k.id);
        return (
          <details key={k.id} open className="rounded-lg border border-neutral-200">
            <summary className="cursor-pointer p-3 font-medium">
              {k.name} · {k.weight}%{k.isBonus ? ' (bonus)' : ''}
              {bd && bd.percent !== null && (
                <span className="ml-2 text-sm font-normal text-neutral-600">
                  now {pct(bd.percent, d)}
                </span>
              )}
            </summary>
            <ul className="divide-y divide-neutral-100">
              {k.items.map((it) => (
                <li key={it.id} className="flex items-start justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <div className="truncate">{it.name}</div>
                    {it.status === 'graded' && it.score && (
                      <div className="text-sm font-semibold">
                        Graded: {pct((it.score.earned / it.score.possible) * 100, d)}
                      </div>
                    )}
                    {it.status === 'pending' && (
                      <div className="text-sm">
                        <span className="assumed">
                          Assumed: {pct(assumedFor(course, ev, it), d)}
                        </span>
                        <label className="ml-2 text-xs text-neutral-600">
                          assume
                          <input
                            aria-label={`Assumed score for ${it.name}`}
                            inputMode="decimal"
                            defaultValue={it.assumedOverride ?? ''}
                            onBlur={(e) => {
                              const v = e.target.value.trim();
                              const n = Number(v);
                              void setAssumedOverride(
                                course.id,
                                it.id,
                                v !== '' && Number.isFinite(n) && n >= 0 ? n : null,
                              );
                            }}
                            className="ml-1 w-14 rounded border border-neutral-300 px-1 py-0.5"
                          />
                        </label>
                      </div>
                    )}
                    {it.status === 'excused' && <div className="text-sm">Excused</div>}
                    {it.status !== 'graded' && (
                      <button
                        className="mt-1 text-xs underline"
                        onClick={() =>
                          void setItemExcused(course.id, it.id, it.status !== 'excused')
                        }
                      >
                        {it.status === 'excused' ? 'Un-excuse' : 'Excuse'}
                      </button>
                    )}
                  </div>
                  {it.status !== 'excused' && (
                    <ScoreInput
                      label={`Score for ${it.name}`}
                      value={scoreText(it.score)}
                      onCommit={(raw) => void setItemScore(course.id, it.id, raw)}
                    />
                  )}
                </li>
              ))}
            </ul>
          </details>
        );
      })}

      {course.rules.length > 0 && (
        <section aria-label="Rules" className="text-sm">
          <h2 className="font-semibold">Rules</h2>
          <ul className="list-disc pl-5">
            {course.rules.map((r, i) => (
              <li key={i}>{ruleText(course, r)}</li>
            ))}
          </ul>
        </section>
      )}

      <TargetSheet course={course} settings={settings} />

      <button
        className="self-start text-sm text-red-800 underline"
        onClick={() => {
          if (window.confirm(`Delete ${course.code} and its grades from this device?`)) {
            void deleteCourse(course.id).then(() => navigate(`/t/${course.termId}`));
          }
        }}
      >
        Delete course
      </button>
    </main>
  );
}
