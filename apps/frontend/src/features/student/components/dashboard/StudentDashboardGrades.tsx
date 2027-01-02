import { formatPercent } from '@/lib/format-percent';
import { Link } from 'react-router';
import { COURSE_THUMBNAILS, type CourseThumbnailKey } from '@/components/course/course-thumbnails';
import { PortalIcon } from '@/components/PortalIcon';
import { formatDate } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import type { StudentDashboardRecentGrades } from '../../model/dashboard-types';
import { dashboardRowClass } from '../student-styles';

const MAX_ROWS = 3;

export function StudentDashboardGrades({
  data,
  thumbnails,
}: {
  data: StudentDashboardRecentGrades;
  /** By delivery. Empty until the courses have loaded. */
  thumbnails: Map<string, CourseThumbnailKey>;
}) {
  if (data.items.length === 0) {
    return (
      <p className="flex items-center gap-3 p-4 text-sm text-neutral-600">
        <PortalIcon name="grades" tone="fill-neutral-300" className="size-10 [&>svg]:size-8" />
        No grades yet. They show here when your teacher grades your work.
      </p>
    );
  }

  return (
    <ul aria-label="Latest grades" className="p-2">
      {data.items.slice(0, MAX_ROWS).map((item) => {
        const thumbnail = thumbnails.get(item.deliveryId);
        return (
          <li key={item.submissionId}>
            <Link
              to={PATHS.student.assignment(item.deliveryId, item.assignmentId)}
              className={dashboardRowClass}
            >
              <span
                className={cn(
                  'grid w-14 shrink-0 justify-items-center rounded-lg py-1.5 text-neutral-900',
                  thumbnail ? COURSE_THUMBNAILS[thumbnail].sky : 'bg-neutral-200',
                )}
              >
                <span className="font-heading text-xl leading-7 font-semibold">{item.letter}</span>{' '}
                {/* Rounded down, like the letter. */}
                <span className="text-xs font-medium tabular-nums">
                  {formatPercent(item.gradePercent)}
                </span>
              </span>{' '}
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="wrap-break-word text-base leading-snug font-semibold text-neutral-900">
                  {item.assignmentTitle}
                </span>{' '}
                <span className="wrap-break-word text-neutral-600">
                  {item.courseTitle} · Graded {formatDate(item.gradedAt)}
                </span>{' '}
                {item.feedbackPreview && (
                  <span className="mt-1 line-clamp-2 wrap-break-word text-neutral-800">
                    {item.feedbackPreview}
                  </span>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
