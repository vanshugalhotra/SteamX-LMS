/** One assignment in a list: due date, submissions and the next action. */
import type { ReactNode } from 'react';
import { CalendarOff } from 'lucide-react';
import { Link } from 'react-router';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { DateTile } from '@/components/DateTile';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import type { Delivery } from '@/features/deliveries/model/types';
import { describeDueDate } from '@/lib/due-date';
import { PATHS } from '@/lib/paths';
import { useReturnState } from '@/lib/use-return-state';
import { cn } from '@/lib/utils';
import type { DeliveryAssignmentSummary } from '../model/types';
import { AssignmentActions } from './AssignmentActions';
import { AssignmentStatusBadge } from './AssignmentStatusBadge';
import { AssignmentVisibility } from './AssignmentVisibility';

export function AssignmentRow({
  delivery,
  assignment,
  context,
}: {
  delivery: Delivery;
  assignment: DeliveryAssignmentSummary;
  /** What the list doesn't say already: the delivery, or the linked lesson. */
  context: ReactNode;
}) {
  const returnState = useReturnState();
  const { title, status, dueAt, submittedCount } = assignment;
  // The status badge says the rest: only an open assignment can be hidden for another reason.
  const waitsForLesson =
    status === 'PUBLISHED' && !assignment.anchorReleased && !isDeliveryBlocked(delivery);

  return (
    <article className="@container relative isolate rounded-lg border border-border bg-white transition-colors hover:border-neutral-400 motion-reduce:transition-none">
      <div className="flex flex-col gap-4 p-4 @4xl:flex-row @4xl:items-center @4xl:gap-6 @4xl:px-5">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          {dueAt ? (
            <DateTile date={new Date(dueAt)} />
          ) : (
            <span className="grid h-12 w-11 shrink-0 place-items-center rounded-lg border border-dashed border-neutral-300 text-neutral-500">
              <CalendarOff className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3 className="min-w-0 font-sans text-base font-semibold">
                <Link
                  to={PATHS.teacher.deliveryAssignment(delivery.id, assignment.id)}
                  state={returnState}
                  className={cn(stretchedLinkClass, 'wrap-anywhere text-neutral-900')}
                >
                  {title}
                </Link>
              </h3>
              <AssignmentStatusBadge status={status} />
            </div>
            <p className="mt-0.5 text-sm wrap-anywhere text-neutral-600">{context}</p>
            <p className="mt-0.5 text-sm text-neutral-600">{describeDueDate(dueAt)}</p>
            {waitsForLesson && (
              // Above the link that covers the row.
              <div className="relative z-10 mt-1.5 w-fit text-sm">
                <AssignmentVisibility delivery={delivery} assignment={assignment} />
              </div>
            )}
          </div>
        </div>
        {(status === 'PUBLISHED' || submittedCount > 0) && (
          <SubmissionProgress delivery={delivery} submitted={submittedCount} />
        )}
        {/* A fixed width, so the progress bars line up from row to row. */}
        <div className="relative z-10 w-fit @4xl:flex @4xl:w-80 @4xl:shrink-0 @4xl:justify-end">
          <AssignmentActions delivery={delivery} assignment={assignment} from={returnState.from} />
        </div>
      </div>
    </article>
  );
}

function SubmissionProgress({ delivery, submitted }: { delivery: Delivery; submitted: number }) {
  const students = delivery.activeStudentCount;
  const percent = students === 0 ? 0 : Math.min(100, (submitted / students) * 100);

  return (
    <div className="w-full max-w-60 @4xl:w-36 @4xl:shrink-0">
      <p className="text-sm text-neutral-700">
        <span className="font-semibold text-neutral-900">{submitted}</span> of {students} submitted
      </p>
      <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-neutral-200">
        <div
          className={cn(
            'h-full rounded-full',
            COURSE_THUMBNAILS[courseThumbnailKey(delivery.course)].bar,
          )}
          style={{ width: `${String(percent)}%` }}
        />
      </div>
    </div>
  );
}
