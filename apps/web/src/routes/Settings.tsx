import { BackupError, SettingsSchema, type Settings as SettingsType } from '@watif/schema';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { InstallHint } from '../components/InstallHint';
import {
  BACKUP_REMINDER_DAYS,
  backupAgeDays,
  backupFileName,
  readLastBackup,
  writeLastBackup,
} from '../lib/backup';
import { useStore } from '../store';

const field = 'w-full rounded border border-neutral-300 p-2 text-base';
const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

interface GpaRowText {
  min: string;
  gpa: string;
}

function errorText(e: unknown): string {
  if (e instanceof BackupError) {
    return [e.message, ...e.issues.slice(0, 3)].join(' · ');
  }
  if (e && typeof e === 'object' && 'issues' in e && Array.isArray(e.issues)) {
    const first = e.issues[0] as { message?: string; path?: unknown[] } | undefined;
    return first?.message ?? 'Invalid value.';
  }
  return e instanceof Error ? e.message : 'Something went wrong.';
}

export function Settings() {
  const settings = useStore((s) => s.settings);
  // Held here, not in the form: the form remounts whenever settings change, including on save.
  const [saved, setSaved] = useState('');
  return (
    <main className="flex flex-col gap-6 p-4">
      <h1 className="text-lg font-semibold">Settings</h1>
      <DefaultsForm
        key={JSON.stringify(settings)}
        settings={settings}
        saved={saved}
        onSaved={setSaved}
      />
      <BackupSection />
      <InstallHint />
      <DeleteSection />
      <section aria-label="About" className="text-xs text-neutral-600">
        <h2 className="text-sm font-semibold text-neutral-700">About</h2>
        <p className="mt-1">
          WatIf keeps everything on this device. Nothing you enter is sent anywhere.
        </p>
        <p className="mt-1">
          Not affiliated with or endorsed by the University of Waterloo. WatIf estimates; your
          instructor&apos;s grading is final.
        </p>
        <p className="mt-1">
          <Link className="underline" to="/privacy">
            Privacy policy
          </Link>
        </p>
      </section>
    </main>
  );
}

function DefaultsForm({
  settings,
  saved,
  onSaved,
}: {
  settings: SettingsType;
  saved: string;
  onSaved: (message: string) => void;
}) {
  const updateSettings = useStore((s) => s.updateSettings);
  const [units, setUnits] = useState(String(settings.defaultUnits));
  const [benchmarks, setBenchmarks] = useState(settings.defaultBenchmarks.join(', '));
  const [mode, setMode] = useState(settings.defaultAssumption.mode);
  const [assume, setAssume] = useState(
    String(
      settings.defaultAssumption.mode === 'fixed'
        ? settings.defaultAssumption.value
        : settings.defaultAssumption.fallback,
    ),
  );
  const [decimals, setDecimals] = useState(String(settings.decimals));
  const [theme, setTheme] = useState(settings.theme);
  const [showGpa, setShowGpa] = useState(settings.showGpa);
  const [gpa, setGpa] = useState<GpaRowText[]>(
    settings.gpaTable.map((r) => ({ min: String(r.min), gpa: String(r.gpa) })),
  );
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    const list = benchmarks
      .split(/[,\s]+/)
      .filter(Boolean)
      .map(Number);
    const a = Number(assume);
    const candidate = {
      schemaVersion: 1,
      defaultUnits: Number(units),
      defaultBenchmarks: list,
      defaultAssumption: mode === 'fixed' ? { mode, value: a } : { mode, fallback: a },
      gpaTable: gpa.map((r) => ({ min: Number(r.min), gpa: Number(r.gpa) })),
      showGpa,
      decimals: Number(decimals),
      theme,
    };
    const check = SettingsSchema.safeParse(candidate);
    onSaved('');
    if (!check.success) {
      setFailed(true);
      setMessage(errorText(check.error));
      return;
    }
    try {
      await updateSettings(check.data);
      setFailed(false);
      setMessage('');
      onSaved('Settings saved.');
    } catch (err) {
      setFailed(true);
      setMessage(errorText(err));
    }
  }

  function setRow(i: number, patch: Partial<GpaRowText>) {
    setGpa((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  }

  return (
    <form onSubmit={(e) => void save(e)} className="flex flex-col gap-3">
      <h2 className="font-semibold">Defaults</h2>
      <label className="text-sm">
        Default units per course
        <input
          inputMode="decimal"
          value={units}
          onChange={(e) => setUnits(e.target.value)}
          list="unit-options"
          className={field}
        />
        <datalist id="unit-options">
          {['0.25', '0.5', '0.75', '1'].map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
      </label>
      <label className="text-sm">
        Benchmarks (%), comma separated
        <input
          value={benchmarks}
          onChange={(e) => setBenchmarks(e.target.value)}
          className={field}
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm">
          Assume ungraded work scores
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as 'courseAverage' | 'fixed')}
            className={field}
          >
            <option value="courseAverage">your course average</option>
            <option value="fixed">a fixed value</option>
          </select>
        </label>
        <label className="text-sm">
          {mode === 'fixed' ? 'Fixed value (%)' : 'Fallback when nothing graded (%)'}
          <input
            inputMode="decimal"
            value={assume}
            onChange={(e) => setAssume(e.target.value)}
            className={field}
          />
        </label>
        <label className="text-sm">
          Decimals
          <select value={decimals} onChange={(e) => setDecimals(e.target.value)} className={field}>
            <option value="1">1</option>
            <option value="2">2</option>
          </select>
        </label>
        <label className="text-sm">
          Theme
          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value as SettingsType['theme'])}
            className={field}
          >
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
      </div>

      <fieldset className="flex flex-col gap-2 rounded-lg border border-neutral-200 p-3">
        <legend className="px-1 text-sm font-medium">4.0 GPA view</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showGpa} onChange={(e) => setShowGpa(e.target.checked)} />
          Show a 4.0 GPA on the term dashboard
        </label>
        <p className="text-xs text-neutral-600">
          Unofficial: Waterloo publishes no 4.0 conversion. This table is approximate and varies by
          grad school. Edit it to match the one you need.
        </p>
        {gpa.map((r, i) => (
          <div key={i} className="flex items-end gap-2">
            <label className="flex-1 text-xs">
              From (%)
              <input
                aria-label={`GPA row ${i + 1} from percent`}
                inputMode="decimal"
                value={r.min}
                onChange={(e) => setRow(i, { min: e.target.value })}
                className={field}
              />
            </label>
            <label className="flex-1 text-xs">
              GPA
              <input
                aria-label={`GPA row ${i + 1} value`}
                inputMode="decimal"
                value={r.gpa}
                onChange={(e) => setRow(i, { gpa: e.target.value })}
                className={field}
              />
            </label>
            <button
              type="button"
              className="pb-2 text-sm underline"
              aria-label={`Remove GPA row ${i + 1}`}
              onClick={() => setGpa((rows) => rows.filter((_, j) => j !== i))}
            >
              Remove
            </button>
          </div>
        ))}
        <button
          type="button"
          className="self-start rounded border border-neutral-400 px-3 py-2 text-sm"
          onClick={() => setGpa((rows) => [...rows, { min: '', gpa: '' }])}
        >
          Add row
        </button>
      </fieldset>

      {(message || saved) && (
        <p
          role={failed ? 'alert' : 'status'}
          className={failed ? 'text-sm text-red-700' : 'text-sm'}
        >
          {message || saved}
        </p>
      )}
      <button className="rounded bg-neutral-900 p-3 font-medium text-white">Save settings</button>
    </form>
  );
}

function BackupSection() {
  const exportBackup = useStore((s) => s.exportBackup);
  const restoreBackup = useStore((s) => s.restoreBackup);
  const navigate = useNavigate();
  const [last, setLast] = useState(readLastBackup);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const age = backupAgeDays(last, new Date());
  const stale = age === null || age >= BACKUP_REMINDER_DAYS;

  async function doExport() {
    try {
      const text = await exportBackup();
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = backupFileName(new Date());
      // Safari and Firefox need the anchor in the document, and the URL must outlive the click.
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      const stamp = new Date().toISOString();
      writeLastBackup(stamp);
      setLast(stamp);
      setFailed(false);
      setMessage(`Exported ${a.download}.`);
    } catch (e) {
      setFailed(true);
      setMessage(`Export failed: ${errorText(e)}`);
    }
  }

  async function doImport(file: File) {
    if (file.size > MAX_BACKUP_BYTES) {
      setFailed(true);
      setMessage('That file is too large to be a WatIf backup.');
      return;
    }
    if (!window.confirm('Replace everything on this device with this backup?')) return;
    try {
      await restoreBackup(await file.text());
      setFailed(false);
      setMessage('Backup restored.');
      navigate('/');
    } catch (e) {
      setFailed(true);
      setMessage(`Restore failed: ${errorText(e)}`);
    }
  }

  return (
    <section aria-label="Backup" className="flex flex-col gap-2">
      <h2 className="font-semibold">Backup</h2>
      <p className="text-sm text-neutral-600">
        Last backup:{' '}
        {age === null ? 'never' : age === 0 ? 'today' : `${age} day${age === 1 ? '' : 's'} ago`}.
      </p>
      {stale && (
        <p className="rounded bg-amber-100 p-2 text-sm text-amber-950">
          ⚠ Browsers can clear site data. Export a backup so you can restore it later.
        </p>
      )}
      <button
        className="self-start rounded border border-neutral-400 px-3 py-2 text-sm"
        onClick={() => void doExport()}
      >
        Export JSON
      </button>
      <label className="text-sm">
        Import JSON (replaces everything on this device)
        <input
          type="file"
          accept=".json,application/json"
          aria-label="Import backup file"
          className={field}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void doImport(file);
          }}
        />
      </label>
      {message && (
        <p
          role={failed ? 'alert' : 'status'}
          className={failed ? 'text-sm text-red-700' : 'text-sm'}
        >
          {message}
        </p>
      )}
    </section>
  );
}

function DeleteSection() {
  const deleteAllData = useStore((s) => s.deleteAllData);
  const navigate = useNavigate();
  const [typed, setTyped] = useState('');
  const [message, setMessage] = useState('');

  async function wipe() {
    try {
      await deleteAllData();
      navigate('/');
    } catch (e) {
      setMessage(`Delete failed: ${errorText(e)}`);
    }
  }

  return (
    <section aria-label="Delete all data" className="flex flex-col gap-2">
      <h2 className="font-semibold text-red-800">Delete all data</h2>
      <p className="text-sm text-neutral-600">
        Removes every term, course and grade from this device, plus cached app files. Export a
        backup first if you might want them back. Type DELETE to confirm.
      </p>
      <input
        aria-label="Type DELETE to confirm"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        className={field}
      />
      <button
        disabled={typed !== 'DELETE'}
        onClick={() => void wipe()}
        className="self-start rounded bg-red-800 px-3 py-2 text-sm text-white disabled:opacity-40"
      >
        Delete all data
      </button>
      {message && (
        <p role="alert" className="text-sm text-red-700">
          {message}
        </p>
      )}
    </section>
  );
}
