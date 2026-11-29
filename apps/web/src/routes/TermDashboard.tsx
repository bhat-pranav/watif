import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { NotFound } from '../components/AppShell';
import { CourseCard } from '../components/CourseCard';
import { Flash } from '../components/Flash';
import { TermTargetSheet } from '../components/TermTargetSheet';
import { pct } from '../lib/format';
import { meanGpa } from '../lib/gpa';
import { useStore } from '../store';
import { termCourseGrades, termSummary } from '../store/selectors';

export function TermDashboard() {
  const { termId } = useParams();
  const term = useStore((s) => s.terms.find((t) => t.id === termId));
  const allCourses = useStore((s) => s.courses);
  const settings = useStore((s) => s.settings);
  const [sheetOpen, setSheetOpen] = useState(false);
  if (!term) return <NotFound what="Term" />;
  const courses = term.courseOrder.flatMap((id) => allCourses[id] ?? []);
  const sum = termSummary(courses, term);
  const gpa = settings.showGpa ? meanGpa(termCourseGrades(courses, term), settings.gpaTable) : null;
  return (
    <main className="flex flex-col gap-4 p-4">
      <header>
        <h1 className="text-lg font-semibold">{term.name}</h1>
        <p className="text-sm text-neutral-600">Term average (projected)</p>
        <Flash text={pct(sum.projected, settings.decimals)} className="text-4xl font-bold" />
        <p className="text-sm text-neutral-600">
          Current: {pct(sum.current, settings.decimals)} · {sum.units} units
        </p>
        {settings.showGpa && (
          <p className="text-sm text-neutral-600">
            4.0 GPA (unofficial, approximate, varies by grad school):{' '}
            <span className="font-medium">{gpa === null ? '—' : gpa.toFixed(2)}</span>
          </p>
        )}
        {courses.length > 0 && (
          <button
            aria-expanded={sheetOpen}
            onClick={() => setSheetOpen((o) => !o)}
            className="mt-2 rounded-full border border-neutral-400 px-3 py-1 text-sm"
          >
            {term.target === undefined ? 'Set a term target' : `Target ${term.target}%`}
          </button>
        )}
      </header>
      {sheetOpen && courses.length > 0 && (
        <TermTargetSheet term={term} courses={courses} settings={settings} />
      )}
      {courses.length === 0 ? (
        <div className="rounded-lg border border-dashed border-neutral-300 p-6 text-center">
          <p className="mb-3">No courses yet.</p>
          <Link to={`/t/${term.id}/add`} className="rounded bg-neutral-900 px-4 py-2 text-white">
            Add a course
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {courses.map((c) => (
            <li key={c.id}>
              <CourseCard course={c} settings={settings} termTarget={term.target} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
