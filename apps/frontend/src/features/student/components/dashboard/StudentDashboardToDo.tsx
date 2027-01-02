import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { CourseCover } from '@/components/course/CourseCover';
import type { CourseThumbnailKey } from '@/components/course/course-thumbnails';
import { describeDueDate } from '@/lib/due-date';
import { PATHS } from '@/lib/paths';
import type {
  StudentDashboardAssignment,
  StudentDashboardAssignments,
} from '../../model/dashboard-types';
import { StudentDueDate } from '../StudentDueDate';
import { RobotAllDone } from '../StudentRobot';
import { dashboardRowClass } from '../student-styles';

const MAX_ROWS = 5;

const isOverdue = ({ status }: StudentDashboardAssignment) => status === 'OVERDUE';

function describeOverdue({ items, total }: StudentDashboardAssignments) {
  const overdue = items.filter(isOverdue).length;
  // The API sends overdue work first and cuts the list, so only a full list can hide more.
  const mayHaveMore = overdue === items.length && total > items.length;
  return `${String(overdue)}${mayHaveMore ? '+' : ''} overdue`;
}

export function StudentDashboardToDo({
  data,
  thumbnails,
}: {
  data: StudentDashboardAssignments;
  /** By delivery. Empty until the courses have loaded. */
  thumbnails: Map<string, CourseThumbnailKey>;
}) {
  const { items } = data;
  if (items.length === 0) return <RobotAllDone title="All done!" />;

  return (
    <>
      {items.some(isOverdue) && (
        <p className="px-4 pt-3 text-sm text-neutral-600">
          <strong className="font-semibold text-danger-ink">{describeOverdue(data)}.</strong> You
          can still submit. It will be marked late.
        </p>
      )}
      <ul aria-label="Assignments to do" className="p-2">
        {items.slice(0, MAX_ROWS).map((item) => {
          const thumbnail = thumbnails.get(item.deliveryId);
          return (
            <li key={item.assignmentId}>
              <Link
                to={PATHS.student.assignment(item.deliveryId, item.assignmentId)}
                className={dashboardRowClass}
              >
                <StudentDueDate dueAt={item.dueAt} overdue={isOverdue(item)} />
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="wrap-break-word text-base leading-snug font-semibold text-neutral-900">
                    {item.title}
                  </span>{' '}
                  <span className="flex min-w-0 items-center gap-1.5 text-neutral-600">
                    {thumbnail && (
                      <CourseCover thumbnail={thumbnail} className="size-5 shrink-0 rounded-sm" />
                    )}
                    <span className="min-w-0 wrap-break-word">{item.courseTitle}</span>
                  </span>{' '}
                  <span
                    className={isOverdue(item) ? 'font-medium text-danger-ink' : 'text-neutral-800'}
                  >
                    {describeDueDate(item.dueAt)}
                  </span>
                </span>
                <ArrowRight
                  className="size-4 shrink-0 self-center text-neutral-900 transition-transform motion-safe:group-hover:translate-x-0.5"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
