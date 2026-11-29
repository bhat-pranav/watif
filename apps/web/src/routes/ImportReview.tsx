import type { ComponentKind, RuleHint } from '@watif/outline-parser';
import { CourseSchema } from '@watif/schema';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { NotFound } from '../components/AppShell';
import { buildCourse, draftWeightTotal } from '../lib/courseDraft';
import {
  hintPatch,
  revertPatch,
  rowsFromDraft,
  rowToDraft,
  type ReviewRow,
} from '../lib/importDraft';
import { newId } from '../lib/ids';
import { useStore } from '../store';
import { useImportQueue, type QueuedImport } from '../store/importQueue';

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
const field = 'w-full rounded border border-neutral-300 p-2 text-base';

function hintTitle(h: RuleHint, rows: readonly ReviewRow[]): string {
  const name =
    h.componentIndex === null
      ? 'unmatched component'
      : (rows.find((r) => r.key === h.componentIndex! + 1)?.name ?? 'removed component');
  switch (h.type) {
    case 'bestOf':
      return `Count best ${h.keep}${h.of ? ` of ${h.of}` : ''} · ${name}`;
    case 'itemCount':
      return `${h.count} items of ${h.perItem}% each · ${name}`;
    case 'bonus':
      return `Bonus marks mentioned · ${name}`;
  }
}

export function ImportReview() {
  const { termId } = useParams();
  const term = useStore((s) => s.terms.find((t) => t.id === termId));
  const queue = useImportQueue((s) => s.queue);
  const done = useImportQueue((s) => s.done);
  if (!term) return <NotFound what="Term" />;
  const item = queue[0];
  if (!item) {
    return (
      <main className="p-6">
        <p>Nothing to review.</p>
        <Link className="underline" to={`/t/${term.id}/add`}>
          Back to Add course
        </Link>
      </main>
    );
  }
  return (
    <ReviewForm
      key={done}
      termId={term.id}
      item={item}
      position={done + 1}
      total={done + queue.length}
    />
  );
}

function ReviewForm({
  termId,
  item,
  position,
  total,
}: {
  termId: string;
  item: QueuedImport;
  position: number;
  total: number;
}) {
  const { draft, hints, warnings, confidence } = item.result;
  const settings = useStore((s) => s.settings);
  const addCourse = useStore((s) => s.addCourse);
  const advance = useImportQueue((s) => s.advance);
  const navigate = useNavigate();
  const [code, setCode] = useState(draft.code);
  const [title, setTitle] = useState(draft.title ?? '');
  const [units, setUnits] = useState(String(settings.defaultUnits));
  const [rows, setRows] = useState<ReviewRow[]>(() => rowsFromDraft(draft.components));
  const [nextKey, setNextKey] = useState(draft.components.length + 1);
  /** hint id -> the field values to restore when the hint is switched off. */
  const [applied, setApplied] = useState<
    Record<string, { previous: Partial<ReviewRow>; written: Partial<ReviewRow> }>
  >({});
  const [anyway, setAnyway] = useState(false);
  const [error, setError] = useState('');

  const drafts = rows.map(rowToDraft);
  const sum = draftWeightTotal(drafts);
  const gap = 100 - sum;
  const balanced = Math.abs(gap) <= 0.01;
  const complete = code.trim() !== '' && rows.length > 0 && rows.every((r) => r.name.trim() !== '');

  function update(key: number, patch: Partial<ReviewRow>) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function toggleHint(h: RuleHint, on: boolean) {
    if (h.componentIndex === null) return;
    const key = h.componentIndex + 1;
    const row = rows.find((r) => r.key === key);
    if (!row) return;
    if (on) {
      const patch = hintPatch(h, row);
      if (!patch) return;
      const prev: Partial<ReviewRow> = {};
      for (const k of Object.keys(patch) as (keyof ReviewRow)[])
        Object.assign(prev, { [k]: row[k] });
      setApplied((a) => ({ ...a, [h.id]: { previous: prev, written: patch } }));
      update(key, patch);
    } else {
      const entry = applied[h.id];
      if (entry) update(key, revertPatch(row, entry.previous, entry.written));
      setApplied((a) => {
        return Object.fromEntries(Object.entries(a).filter(([id]) => id !== h.id));
      });
    }
  }

  function next(lastId?: string) {
    const more = total - position > 0;
    advance();
    if (more) return;
    navigate(lastId && total === 1 ? `/t/${termId}/c/${lastId}` : `/t/${termId}`);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const course = buildCourse(
      termId,
      {
        code,
        title,
        ...(draft.section ? { section: draft.section } : {}),
        units: Number(units),
        components: drafts,
        source: {
          kind: item.kind,
          ...(draft.outlineId ? { outlineId: draft.outlineId } : {}),
          importedAt: new Date().toISOString(),
        },
      },
      newId,
      settings,
    );
    const check = CourseSchema.safeParse(course);
    if (!check.success) {
      setError(check.error.issues[0]?.message ?? 'Invalid course');
      return;
    }
    const saved = await addCourse(check.data);
    next(saved.id);
  }

  return (
    <main className="p-4">
      <h1 className="text-lg font-semibold">Review import</h1>
      <p className="mb-3 text-sm text-neutral-600">
        {total > 1 && `${position} of ${total} · `}
        {item.label} · Confidence: {confidence}
      </p>

      {warnings.length > 0 && (
        <ul
          aria-label="Import warnings"
          className="mb-3 flex flex-col gap-1 rounded bg-amber-100 p-3 text-sm text-amber-950"
        >
          {warnings.map((w, i) => (
            <li key={i}>⚠ {w.message}</li>
          ))}
        </ul>
      )}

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
            {Array.from(new Set(['0.25', '0.5', '0.75', '1', units])).map((u) => (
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
                Count best N
                <input
                  aria-label={`Component ${i + 1} best N`}
                  inputMode="numeric"
                  value={r.keep}
                  onChange={(e) => update(r.key, { keep: e.target.value })}
                  className={field}
                />
              </label>
            </div>
            {r.keep.trim() !== '' && Number(r.keep) >= Math.max(1, Number(r.itemCount) || 1) && (
              <p role="note" className="text-sm text-amber-950">
                ⚠ Best N is ignored unless it is less than the number of items.
              </p>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={r.isBonus}
                onChange={(e) => update(r.key, { isBonus: e.target.checked })}
              />
              Bonus (on top of 100%)
            </label>
            <button
              type="button"
              className="self-start text-sm underline"
              onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
            >
              Remove component
            </button>
          </fieldset>
        ))}

        <button
          type="button"
          className="self-start rounded border border-neutral-400 px-3 py-2 text-sm"
          onClick={() => {
            setRows((rs) => [
              ...rs,
              {
                key: nextKey,
                name: '',
                weight: '',
                kind: 'assignment',
                isBonus: false,
                itemCount: '1',
                keep: '',
              },
            ]);
            setNextKey((k) => k + 1);
          }}
        >
          Add component
        </button>

        {hints.length > 0 && (
          <section aria-label="Suggested rules" className="flex flex-col gap-2">
            <h2 className="text-sm font-medium">Suggested from the outline text</h2>
            <p className="text-xs text-neutral-600">Nothing is applied until you switch it on.</p>
            {hints.map((h) => {
              const row =
                h.componentIndex === null
                  ? undefined
                  : rows.find((r) => r.key === h.componentIndex! + 1);
              const usable = row !== undefined && h.type !== 'bonus';
              return (
                <div key={h.id} className="rounded border border-neutral-200 p-3 text-sm">
                  <label className="flex items-center gap-2 font-medium">
                    {h.type !== 'bonus' && (
                      <input
                        type="checkbox"
                        disabled={!usable}
                        checked={h.id in applied}
                        onChange={(e) => toggleHint(h, e.target.checked)}
                      />
                    )}
                    {hintTitle(h, rows)}
                  </label>
                  <blockquote className="mt-1 text-neutral-600">&ldquo;{h.quote}&rdquo;</blockquote>
                  {h.type === 'bonus' && (
                    <p className="mt-1 text-xs">Add a bonus component above if this applies.</p>
                  )}
                </div>
              );
            })}
          </section>
        )}

        <p
          role="status"
          className={`rounded p-3 text-sm ${balanced ? 'bg-neutral-100' : 'bg-amber-100 text-amber-950'}`}
        >
          {balanced
            ? `Weights total ${sum}%.`
            : `⚠ Weights total ${sum}%, which is ${Math.abs(gap)} ${gap > 0 ? 'short of' : 'over'} 100.`}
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
        {total > 1 && (
          <button type="button" className="text-sm underline" onClick={() => next()}>
            Skip this file
          </button>
        )}
      </form>
    </main>
  );
}
