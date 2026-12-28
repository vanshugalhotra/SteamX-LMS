import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { describeDueDate } from '@/lib/due-date';
import { PATHS } from '@/lib/paths';
import { getAssignmentStatus } from '../model/assignment-status';
import type {
  StudentDashboardAssignment,
  StudentDashboardAssignments,
} from '../model/dashboard-types';
import { rowClass } from './student-styles';

const MAX_ROWS = 5;

const isOverdue = ({ status }: StudentDashboardAssignment) => status === 'OVERDUE';

function describeOverdue({ items, total }: StudentDashboardAssignments) {
  const overdue = items.filter(isOverdue).length;
  // The API sends overdue work first and cuts the list, so only a full list can hide more.
  const mayHaveMore = overdue === items.length && total > items.length;
  return `${String(overdue)}${mayHaveMore ? '+' : ''} overdue`;
}

export function StudentDashboardToDo({ data }: { data: StudentDashboardAssignments }) {
  const { items, total } = data;
  if (items.length === 0) {
    return <p className="mt-3 text-sm text-gray-600">All done! Nothing to hand in.</p>;
  }

  return (
    <>
      {items.some(isOverdue) && (
        <p className="mt-2 text-sm text-gray-600">
          <strong className="text-danger-ink">{describeOverdue(data)}.</strong> You can still submit
          late work. It will be marked late.
        </p>
      )}
      <ul aria-label="Assignments to do" className="mt-4 space-y-3">
        {items.slice(0, MAX_ROWS).map((item) => {
          const badge = getAssignmentStatus({
            submissionState: 'NOT_SUBMITTED',
            dueAt: item.dueAt,
            submittedAt: null,
            isLate: isOverdue(item),
            grade: null,
          });
          return (
            <li
              key={item.assignmentId}
              className={`${rowClass} relative isolate flex items-start justify-between gap-3 hover:bg-gray-50`}
            >
              <div className="min-w-0">
                <h3 className="wrap-break-word text-sm leading-snug font-semibold">
                  <Link
                    to={PATHS.student.assignment(item.deliveryId, item.assignmentId)}
                    className={stretchedLinkClass}
                  >
                    {item.title}
                  </Link>
                </h3>
                <p className="mt-1 wrap-break-word text-xs text-gray-600">
                  {item.courseTitle} · {describeDueDate(item.dueAt)}
                </p>
              </div>
              <Badge variant={badge.variant}>{badge.label}</Badge>
            </li>
          );
        })}
      </ul>
      {total > MAX_ROWS && (
        <Link
          to={PATHS.student.assignments}
          className="mt-4 inline-block rounded-lg text-sm font-medium underline decoration-brand-coral decoration-2 underline-offset-4 outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
        >
          See all {total.toLocaleString()} <span className="sr-only">assignments to do</span>
        </Link>
      )}
    </>
  );
}
