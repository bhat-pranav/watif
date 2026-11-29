import type { Term } from '@watif/schema';
import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { useStore } from '../store';

export const APP_NAME = 'WatIf';

function guessTerm(): { season: Term['season']; year: number } {
  const d = new Date();
  const m = d.getMonth();
  const season = m <= 3 ? 'Winter' : m <= 7 ? 'Spring' : 'Fall';
  return { season, year: d.getFullYear() };
}

export function Welcome() {
  const active = useStore((s) => s.terms.filter((t) => t.status === 'active').at(-1));
  const createTerm = useStore((s) => s.createTerm);
  const navigate = useNavigate();
  const [season, setSeason] = useState(() => guessTerm().season);
  const [year, setYear] = useState(() => String(guessTerm().year));
  const [error, setError] = useState('');

  if (active) return <Navigate to={`/t/${active.id}`} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const y = Number(year);
    if (!Number.isInteger(y) || y < 2000 || y > 2100) {
      setError('Enter a year between 2000 and 2100');
      return;
    }
    const term = await createTerm({ season, year: y });
    navigate(`/t/${term.id}`);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="text-3xl font-bold">{APP_NAME}</h1>
      <p className="text-neutral-600">Your grades stay on this device.</p>
      <form onSubmit={submit} className="flex flex-col gap-3">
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
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <button className="rounded bg-neutral-900 p-3 font-medium text-white">Create term</button>
      </form>
    </main>
  );
}
