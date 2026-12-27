import { Link } from 'react-router';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { formatDate } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import { formatStudentGrade } from '../model/assignment-status';
import type { StudentDashboardRecentGrades } from '../model/dashboard-types';

const MAX_ROWS = 3;

export function StudentDashboardGrades({ data }: { data: StudentDashboardRecentGrades }) {
  if (data.items.length === 0) {
    return (
      <p className="mt-3 text-sm text-gray-600">
        No grades yet. They show here when your teacher grades your work.
      </p>
    );
  }

  return (
    <>
      <ul aria-label="Latest grades" className="mt-4 space-y-2">
        {data.items.slice(0, MAX_ROWS).map((item) => (
          <li
            key={item.submissionId}
            className="relative isolate rounded-2xl border border-gray-200 p-3 hover:bg-gray-50"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="min-w-0 wrap-break-word text-sm leading-snug font-semibold">
                <Link
                  to={PATHS.student.assignment(item.deliveryId, item.assignmentId)}
                  className={stretchedLinkClass}
                >
                  {item.assignmentTitle}
                </Link>
              </h3>
              <strong className="shrink-0 text-sm">
                {formatStudentGrade({ letter: item.letter, percent: item.gradePercent })}
              </strong>
            </div>
            <p className="mt-1 wrap-break-word text-xs text-gray-600">
              {item.courseTitle} · Graded {formatDate(item.gradedAt)}
            </p>
            {item.feedbackPreview && (
              <p className="mt-2 line-clamp-2 wrap-break-word text-sm text-gray-700">
                {item.feedbackPreview}
              </p>
            )}
          </li>
        ))}
      </ul>
      <Link
        to={PATHS.student.grades}
        className="mt-4 inline-block rounded-lg text-sm font-medium underline decoration-brand-coral decoration-2 underline-offset-4 outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
      >
        See all grades
      </Link>
    </>
  );
}
