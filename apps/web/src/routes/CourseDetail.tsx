import { evaluateCourse } from '@watif/engine';
import {
  ShareCodecError,
  courseInvariantIssues,
  type Course,
  type Settings,
} from '@watif/schema';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { NotFound } from '../components/AppShell';
import { Flash } from '../components/Flash';
import { ScoreInput, scoreText } from '../components/ScoreInput';
import { TargetSheet } from '../components/TargetSheet';
import { pct } from '../lib/format';
import { ruleText } from '../lib/ruleText';
import { makeShareLink } from '../lib/shareLink';
import { useStore } from '../store';
import { assumedFor } from '../store/selectors';

function ShareStructure({ course }: { course: Course }) {
  const termName = useStore((s) => s.terms.find((t) => t.id === course.termId)?.name);
  const [link, setLink] = useState('');
  const [message, setMessage] = useState('');

  function create() {
    try {
      setLink(makeShareLink(course, termName, window.location.origin));
      setMessage('');
    } catch (e) {
      setLink('');
      setMessage(
        e instanceof ShareCodecError
          ? e.message
          : 'This course cannot be shared as a link. Check for very long names.',
      );
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setMessage('Link copied.');
    } catch {
      setMessage('Copy failed. Select the link and copy it by hand.');
    }
  }

  return (
    <section aria-label="Share structure" className="flex flex-col gap-2 text-sm">
      <h2 className="font-semibold">Share structure</h2>
      <p className="text-neutral-600">
        Components, weights and rules only. No grades, targets or notes are included.
      </p>
      {link === '' ? (
        <button
          className="self-start rounded border border-neutral-400 px-3 py-2"
          onClick={create}
        >
          Create share link
        </button>
      ) : (
        <>
          <input
            readOnly
            aria-label="Share link"
            value={link}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded border border-neutral-300 p-2 text-base"
          />
          <button
            className="self-start rounded border border-neutral-400 px-3 py-2"
            onClick={() => void copy()}
          >
            Copy link
          </button>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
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

      <ShareStructure course={course} />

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
