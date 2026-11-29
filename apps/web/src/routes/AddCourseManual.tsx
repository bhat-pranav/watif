import { CourseSchema, type ComponentKind } from '@watif/schema';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { NotFound } from '../components/AppShell';
import { buildCourse, draftWeightTotal, type DraftComponent } from '../lib/courseDraft';
import { newId } from '../lib/ids';
import { useStore } from '../store';

const KINDS: ComponentKind[] = [
  'assignment',
  'quiz',
  'lab',
  'midterm',
  'final',
  'project',
  'participation',
  'other',
];

interface Row {
  key: number;
  name: string;
  weight: string;
  kind: ComponentKind;
  isBonus: boolean;
  itemCount: string;
  keep: string;
}

const blank = (key: number): Row => ({
  key,
  name: '',
  weight: '',
  kind: 'assignment',
  isBonus: false,
  itemCount: '1',
  keep: '',
});

const field = 'w-full rounded border border-neutral-300 p-2 text-base';

function toDraft(r: Row): DraftComponent {
  const keep = Number(r.keep);
  return {
    name: r.name,
    weight: Number(r.weight) || 0,
    kind: r.kind,
    isBonus: r.isBonus,
    itemCount: Math.max(1, Math.floor(Number(r.itemCount) || 1)),
    ...(r.keep.trim() !== '' && Number.isFinite(keep) ? { keep } : {}),
  };
}

export function AddCourseManual() {
  const { termId } = useParams();
  const term = useStore((s) => s.terms.find((t) => t.id === termId));
  const settings = useStore((s) => s.settings);
  const addCourse = useStore((s) => s.addCourse);
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [units, setUnits] = useState(String(settings.defaultUnits));
  const [rows, setRows] = useState<Row[]>([blank(1)]);
  const [nextKey, setNextKey] = useState(2);
  const [anyway, setAnyway] = useState(false);
  const [error, setError] = useState('');

  if (!term) return <NotFound what="Term" />;

  const drafts = rows.map(toDraft);
  const total = draftWeightTotal(drafts);
  const gap = 100 - total;
  const balanced = Math.abs(gap) <= 0.01;
  const complete = code.trim() !== '' && rows.every((r) => r.name.trim() !== '');

  function update(key: number, patch: Partial<Row>) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!term) return;
    const course = buildCourse(
      term.id,
      { code, title, units: Number(units), components: drafts },
      newId,
      settings,
    );
    const check = CourseSchema.safeParse(course);
    if (!check.success) {
      setError(check.error.issues[0]?.message ?? 'Invalid course');
      return;
    }
    const saved = await addCourse(check.data);
    navigate(`/t/${term.id}/c/${saved.id}`);
  }

  return (
    <main className="p-4">
      <h1 className="text-lg font-semibold">Add course · {term.name}</h1>
      <p className="mb-3 text-sm text-neutral-600">Build it by hand, one component at a time.</p>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label className="text-sm">
          Course code
          <input value={code} onChange={(e) => setCode(e.target.value)} className={field} />
        </label>
        <label className="text-sm">
          Title (optional)
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
        </label>
        <label className="text-sm">
          Units
          <select value={units} onChange={(e) => setUnits(e.target.value)} className={field}>
            {['0.25', '0.5', '0.75', '1'].map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </label>

        {rows.map((r, i) => (
          <fieldset
            key={r.key}
            className="flex flex-col gap-2 rounded-lg border border-neutral-200 p-3"
          >
            <legend className="px-1 text-sm font-medium">Component {i + 1}</legend>
            <label className="text-sm">
              Name
              <input
                aria-label={`Component ${i + 1} name`}
                value={r.name}
                onChange={(e) => update(r.key, { name: e.target.value })}
                className={field}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm">
                Weight (%)
                <input
                  aria-label={`Component ${i + 1} weight`}
                  inputMode="decimal"
                  value={r.weight}
                  onChange={(e) => update(r.key, { weight: e.target.value })}
                  className={field}
                />
              </label>
              <label className="text-sm">
                Kind
                <select
                  aria-label={`Component ${i + 1} kind`}
                  value={r.kind}
                  onChange={(e) => update(r.key, { kind: e.target.value as ComponentKind })}
                  className={field}
                >
                  {KINDS.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                Items
                <input
                  aria-label={`Component ${i + 1} items`}
                  inputMode="numeric"
                  value={r.itemCount}
                  onChange={(e) => update(r.key, { itemCount: e.target.value })}
                  className={field}
                />
              </label>
              <label className="text-sm">
                Count best N (optional)
                <input
                  aria-label={`Component ${i + 1} best N`}
                  inputMode="numeric"
                  value={r.keep}
                  onChange={(e) => update(r.key, { keep: e.target.value })}
                  className={field}
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={r.isBonus}
                onChange={(e) => update(r.key, { isBonus: e.target.checked })}
              />
              Bonus (on top of 100%)
            </label>
            {rows.length > 1 && (
              <button
                type="button"
                className="self-start text-sm underline"
                onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
              >
                Remove component
              </button>
            )}
          </fieldset>
        ))}

        <button
          type="button"
          className="self-start rounded border border-neutral-400 px-3 py-2 text-sm"
          onClick={() => {
            setRows((rs) => [...rs, blank(nextKey)]);
            setNextKey((k) => k + 1);
          }}
        >
          Add component
        </button>

        <p
          role="status"
          className={`rounded p-3 text-sm ${balanced ? 'bg-neutral-100' : 'bg-amber-100 text-amber-950'}`}
        >
          {balanced
            ? `Weights total ${total}%.`
            : `⚠ Weights total ${total}%, which is ${Math.abs(gap)} ${gap > 0 ? 'short of' : 'over'} 100.`}
        </p>
        {!balanced && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={anyway} onChange={(e) => setAnyway(e.target.checked)} />
            Save anyway
          </label>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <button
          disabled={!complete || (!balanced && !anyway)}
          className="rounded bg-neutral-900 p-3 font-medium text-white disabled:opacity-40"
        >
          Save course
        </button>
      </form>
    </main>
  );
}
