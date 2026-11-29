import { useState } from 'react';
import { parseScore } from '../lib/score';

interface Props {
  label: string;
  /** Current committed score as text ("" when ungraded). */
  value: string;
  onCommit: (raw: string | null) => void;
}

export function ScoreInput({ label, value, onCommit }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? value;
  const parsed = draft !== null && draft.trim() !== '' ? parseScore(draft) : null;

  function commit() {
    if (draft === null) return;
    if (draft.trim() === '') {
      setDraft(null);
      if (value !== '') onCommit(null);
      return;
    }
    if (parsed?.ok) {
      setDraft(null);
      if (draft.trim() !== value) onCommit(draft);
    }
  }

  return (
    <div className="flex w-32 flex-col items-end">
      <input
        aria-label={label}
        inputMode="decimal"
        placeholder="38/45 or 84%"
        value={text}
        aria-invalid={parsed !== null && !parsed.ok}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') setDraft(null);
        }}
        className="w-full rounded border border-neutral-300 px-2 py-2 text-right text-base aria-invalid:border-red-600"
      />
      <span aria-live="polite" className="h-4 text-xs text-neutral-600">
        {parsed ? (parsed.ok ? parsed.preview : `⚠ ${parsed.error}`) : ''}
      </span>
    </div>
  );
}

export function scoreText(score: { earned: number; possible: number } | undefined): string {
  if (!score) return '';
  return score.possible === 100 ? `${score.earned}%` : `${score.earned}/${score.possible}`;
}
