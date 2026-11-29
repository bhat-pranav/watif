import {
  ShareCodecError,
  parseShareFragment,
  shareToCourse,
  type Course,
  type CourseStructureShare,
  type Settings,
  type Term,
} from '@watif/schema';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { newId } from '../lib/ids';
import { ruleText } from '../lib/ruleText';
import { useStore } from '../store';

type Decoded = { share: CourseStructureShare; preview: Course } | { error: string };

function decode(hash: string, settings: Settings): Decoded {
  if (hash.replace('#', '') === '') return { error: 'This link has no share code.' };
  try {
    const share = parseShareFragment(hash);
    // Build the preview here so a payload the course schema rejects becomes an error message,
    // not a crash during render.
    const preview = shareToCourse(share, {
      newId,
      termId: 'preview',
      assumption: settings.defaultAssumption,
      importedAt: new Date().toISOString(),
    });
    return { share, preview };
  } catch (e) {
    if (!(e instanceof ShareCodecError)) return { error: 'This share link could not be used.' };
    return { error: e.message };
  }
}

function guessTerm(): { season: Term['season']; year: number } {
  const d = new Date();
  const m = d.getMonth();
  return { season: m <= 3 ? 'Winter' : m <= 7 ? 'Spring' : 'Fall', year: d.getFullYear() };
}

export function ShareView() {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const settings = useStore((s) => s.settings);
  const allTerms = useStore((s) => s.terms);
  const terms = useMemo(() => allTerms.filter((t) => t.status === 'active'), [allTerms]);
  const createTerm = useStore((s) => s.createTerm);
  const addCourse = useStore((s) => s.addCourse);
  const decoded = useMemo(() => decode(hash, settings), [hash, settings]);
  const [termId, setTermId] = useState('');
  const [season, setSeason] = useState(() => guessTerm().season);
  const [year, setYear] = useState(() => String(guessTerm().year));
  const [error, setError] = useState('');

  if ('error' in decoded) {
    return (
      <main className="mx-auto flex max-w-md flex-col gap-3 p-6">
        <h1 className="text-lg font-semibold">Share link</h1>
        <p role="alert" className="rounded bg-amber-100 p-3 text-sm text-amber-950">
          ⚠ {decoded.error}
        </p>
        <Link className="underline" to="/">
          Back to start
        </Link>
      </main>
    );
  }

  const { share, preview } = decoded;
  const selected = terms.find((t) => t.id === termId) ?? terms.at(-1);
  const total = share.components.reduce((s, c) => (c.isBonus ? s : s + c.weight), 0);

  async function add(targetTermId: string) {
    try {
      const course = shareToCourse(share, {
        newId,
        termId: targetTermId,
        assumption: settings.defaultAssumption,
        importedAt: new Date().toISOString(),
      });
      const saved = await addCourse(course);
      navigate(`/t/${targetTermId}/c/${saved.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add this course.');
    }
  }

  async function createAndAdd(e: FormEvent) {
    e.preventDefault();
    const y = Number(year);
    if (!Number.isInteger(y) || y < 2000 || y > 2100) {
      setError('Enter a year between 2000 and 2100');
      return;
    }
    const term = await createTerm({ season, year: y });
    await add(term.id);
  }

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-6">
      <h1 className="text-lg font-semibold">
        {share.code}
        {share.title ? ` · ${share.title}` : ''}
      </h1>
      <p className="text-sm text-neutral-600">
        A classmate shared this course structure
        {share.term ? ` (${share.term})` : ''}. It has components, weights and rules only. No grades
        are included.
      </p>

      <ul aria-label="Components" className="divide-y divide-neutral-100 rounded-lg border">
        {share.components.map((c, i) => (
          <li key={i} className="flex justify-between gap-3 p-3 text-sm">
            <span>
              {c.name}
              {c.isBonus ? ' (bonus)' : ''}
              {c.itemCount > 1 ? ` · ${c.itemCount} items` : ''}
            </span>
            <span className="font-medium">{c.weight}%</span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-neutral-600">
        Weights total {total}% · {share.units} units
      </p>

      {preview.rules.length > 0 && (
        <section aria-label="Rules" className="text-sm">
          <h2 className="font-semibold">Rules</h2>
          <ul className="list-disc pl-5">
            {preview.rules.map((r, i) => (
              <li key={i}>{ruleText(preview, r)}</li>
            ))}
          </ul>
        </section>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      {terms.length === 0 ? (
        <form onSubmit={(e) => void createAndAdd(e)} className="flex flex-col gap-3">
          <p className="text-sm">You have no term yet. Create one to add this course to.</p>
          <label className="flex flex-col gap-1 text-sm">
            Season
            <select
              value={season}
              onChange={(e) => setSeason(e.target.value as Term['season'])}
              className="rounded border border-neutral-300 p-2 text-base"
            >
              <option>Winter</option>
              <option>Spring</option>
              <option>Fall</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Year
            <input
              inputMode="numeric"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="rounded border border-neutral-300 p-2 text-base"
            />
          </label>
          <button className="rounded bg-neutral-900 p-3 font-medium text-white">
            Create term and add course
          </button>
        </form>
      ) : (
        <div className="flex flex-col gap-3">
          {terms.length > 1 && (
            <label className="flex flex-col gap-1 text-sm">
              Add to term
              <select
                value={selected?.id ?? ''}
                onChange={(e) => setTermId(e.target.value)}
                className="rounded border border-neutral-300 p-2 text-base"
              >
                {terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            className="rounded bg-neutral-900 p-3 font-medium text-white"
            onClick={() => selected && void add(selected.id)}
          >
            Add to {selected ? selected.name : 'my term'}
          </button>
        </div>
      )}
      <p className="text-xs text-neutral-600">
        This link holds the course structure only.{' '}
        <Link className="underline" to="/privacy">
          Privacy
        </Link>
      </p>
    </main>
  );
}
