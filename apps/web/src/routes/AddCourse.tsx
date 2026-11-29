import { useState, type DragEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { NotFound } from '../components/AppShell';
import { readOutlineFile, type FileOutcome } from '../lib/readFile';
import { extractShareCode } from '../lib/shareLink';
import { useStore } from '../store';
import { useImportQueue } from '../store/importQueue';

const card = 'flex flex-col gap-2 rounded-lg border border-neutral-200 p-4';

export function AddCourse() {
  const { termId } = useParams();
  const term = useStore((s) => s.terms.find((t) => t.id === termId));
  const startQueue = useImportQueue((s) => s.start);
  const navigate = useNavigate();
  const [outcomes, setOutcomes] = useState<FileOutcome[]>([]);
  const [busy, setBusy] = useState(false);
  const [shareText, setShareText] = useState('');
  const [shareError, setShareError] = useState('');

  if (!term) return <NotFound what="Term" />;
  const base = `/t/${term.id}/add`;

  function review(good: Extract<FileOutcome, { ok: true }>[]) {
    startQueue(good.map((o) => ({ kind: 'outline-html', label: o.name, result: o.result })));
    navigate(`${base}/review`);
  }

  async function handleFiles(list: FileList | File[]) {
    const files = Array.from(list);
    if (files.length === 0) return;
    setBusy(true);
    const results = await Promise.all(files.map(readOutlineFile));
    setBusy(false);
    const good = results.filter((r): r is Extract<FileOutcome, { ok: true }> => r.ok);
    if (good.length === results.length) review(good);
    else setOutcomes(results);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    void handleFiles(e.dataTransfer.files);
  }

  const good = outcomes.filter((r): r is Extract<FileOutcome, { ok: true }> => r.ok);
  const bad = outcomes.filter((r) => !r.ok);

  return (
    <main className="flex flex-col gap-3 p-4">
      <h1 className="text-lg font-semibold">Add course · {term.name}</h1>

      <section className={card} aria-labelledby="add-file">
        <h2 id="add-file" className="font-medium">
          Outline HTML file
        </h2>
        <ol className="list-decimal pl-5 text-sm text-neutral-700">
          <li>Open the course outline on outline.uwaterloo.ca while signed in.</li>
          <li>Save the page as an HTML file (Ctrl/Cmd+S).</li>
          <li>Choose the file here. It is read on this device and never uploaded.</li>
        </ol>
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={onDrop}
          className="flex cursor-pointer flex-col items-center gap-1 rounded border border-dashed border-neutral-400 p-4 text-center text-sm"
        >
          <span className="font-medium underline">Choose outline files</span>
          <span className="text-neutral-600">or drop .html files here (5 MB max each)</span>
          <input
            type="file"
            multiple
            accept=".html,.htm,text/html"
            className="sr-only"
            aria-label="Outline HTML files"
            onChange={(e) => {
              void handleFiles(e.target.files ?? []);
              e.target.value = '';
            }}
          />
        </label>
        {busy && (
          <p role="status" className="text-sm">
            Reading…
          </p>
        )}
        {bad.length > 0 && (
          <div role="alert" className="rounded bg-amber-100 p-3 text-sm text-amber-950">
            <ul>
              {bad.map((b, i) => (
                <li key={i}>
                  ⚠ {b.name}: {!b.ok && b.error}
                </li>
              ))}
            </ul>
            {good.length > 0 && (
              <button
                type="button"
                className="mt-2 rounded bg-neutral-900 px-3 py-2 text-white"
                onClick={() => review(good)}
              >
                Continue with {good.length} {good.length === 1 ? 'file' : 'files'}
              </button>
            )}
          </div>
        )}
      </section>

      <section className={card} aria-labelledby="add-paste">
        <h2 id="add-paste" className="font-medium">
          Paste text
        </h2>
        <p className="text-sm text-neutral-700">
          Copy the assessment table from any outline or PDF and paste it in.
        </p>
        <Link
          to={`${base}/paste`}
          className="self-start rounded border border-neutral-400 px-3 py-2 text-sm"
        >
          Paste a table
        </Link>
      </section>

      <section className={card} aria-labelledby="add-share">
        <h2 id="add-share" className="font-medium">
          Share code
        </h2>
        <p className="text-sm text-neutral-700">
          Paste a classmate&apos;s share link or code. It has structure only, no grades.
        </p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const code = extractShareCode(shareText);
            if (code === null) {
              setShareError('That does not look like a share link or code.');
              return;
            }
            navigate(`/s#${code}`);
          }}
        >
          <input
            aria-label="Share link or code"
            value={shareText}
            onChange={(e) => setShareText(e.target.value)}
            className="min-w-0 flex-1 rounded border border-neutral-300 p-2 text-base"
          />
          <button className="rounded border border-neutral-400 px-3 py-2 text-sm">Preview</button>
        </form>
        {shareError && (
          <p role="alert" className="text-sm text-red-700">
            {shareError}
          </p>
        )}
      </section>

      <section className={card} aria-labelledby="add-manual">
        <h2 id="add-manual" className="font-medium">
          Build manually
        </h2>
        <p className="text-sm text-neutral-700">Type in the components yourself.</p>
        <Link
          to={`${base}/manual`}
          className="self-start rounded border border-neutral-400 px-3 py-2 text-sm"
        >
          Build manually
        </Link>
      </section>
    </main>
  );
}
