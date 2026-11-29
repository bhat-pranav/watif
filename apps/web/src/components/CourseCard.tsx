import { evaluateCourse } from '@watif/engine';
import type { Course, Settings } from '@watif/schema';
import { Link } from 'react-router';
import { pct, statusLabel } from '../lib/format';
import { courseStatus, gradedShare } from '../store/selectors';
import { Flash } from './Flash';

export function CourseCard({
  course,
  settings,
  termTarget,
}: {
  course: Course;
  settings: Settings;
  termTarget?: number;
}) {
  const ev = evaluateCourse(course);
  const share = gradedShare(course);
  const status = courseStatus(course, ev, termTarget, settings.decimals);
  return (
    <Link
      to={`/t/${course.termId}/c/${course.id}`}
      className="block rounded-lg border border-neutral-200 p-4"
    >
      <div className="flex items-baseline justify-between">
        <span className="font-semibold">{course.code}</span>
        <Flash text={pct(ev.projected, settings.decimals)} className="text-xl font-bold" />
      </div>
      <div className="mt-1 flex justify-between text-sm text-neutral-600">
        <span>Current: {pct(ev.current, settings.decimals)}</span>
        <span>{statusLabel(status)}</span>
      </div>
      <div
        role="progressbar"
        aria-label={`${course.code} graded weight`}
        aria-valuenow={Math.round(share)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-2 h-2 rounded bg-neutral-100"
      >
        <div className="h-2 rounded bg-neutral-700" style={{ width: `${share}%` }} />
      </div>
      <p className="mt-1 text-xs text-neutral-500">{Math.round(share)}% of weight graded</p>
    </Link>
  );
}
