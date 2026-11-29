import { parsePasteText } from '@watif/outline-parser';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { NotFound } from '../components/AppShell';
import { useStore } from '../store';
import { useImportQueue } from '../store/importQueue';

export function AddPaste() {
  const { termId } = useParams();
  const term = useStore((s) => s.terms.find((t) => t.id === termId));
  const startQueue = useImportQueue((s) => s.start);
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  if (!term) return <NotFound what="Term" />;

  function submit() {
    if (!term) return;
    const result = parsePasteText(text);
    if (result.draft.components.length === 0) {
      setError('No rows with a weight were found. Paste lines like "Midterm 30%".');
      return;
    }
    startQueue([{ kind: 'paste', label: 'Pasted text', result }]);
    navigate(`/t/${term.id}/add/review`);
  }

  return (
    <main className="flex flex-col gap-3 p-4">
      <h1 className="text-lg font-semibold">Paste text · {term.name}</h1>
      <p className="text-sm text-neutral-600">
        One component per line. Tabs or two or more spaces separate the name from the weight.
      </p>
      <label className="text-sm">
        Assessment table
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError('');
          }}
          rows={10}
          className="w-full rounded border border-neutral-300 p-2 text-base"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={text.trim() === ''}
        onClick={submit}
        className="rounded bg-neutral-900 p-3 font-medium text-white disabled:opacity-40"
      >
        Review
      </button>
    </main>
  );
}
