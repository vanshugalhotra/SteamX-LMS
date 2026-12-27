import type { ReactNode } from 'react';
import { CalendarDays, ClipboardList } from 'lucide-react';
import { Link } from 'react-router';
import type { Delivery } from '@/features/deliveries/model/types';
import { PATHS } from '@/lib/paths';
import { useReturnState } from '@/lib/use-return-state';
import { describeDueDate } from '../model/due-date';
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
  const { status, submittedCount } = assignment;

  return (
    <article className="flex items-start gap-3 rounded-2xl border border-gray-200 bg-white p-5">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-100 text-brand-navy">
        <ClipboardList className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link
              to={PATHS.teacher.deliveryAssignment(delivery.id, assignment.id)}
              state={returnState}
              className="text-sm font-semibold text-brand-navy underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
            >
              {assignment.title}
            </Link>
            <p className="mt-1 text-xs text-gray-600">{context}</p>
          </div>
          <AssignmentStatusBadge status={status} />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            {describeDueDate(assignment.dueAt)}
          </span>
          {(status === 'PUBLISHED' || submittedCount > 0) && (
            <span>
              {submittedCount} of {delivery.activeStudentCount} submitted
            </span>
          )}
          <AssignmentVisibility delivery={delivery} assignment={assignment} />
        </div>
        <AssignmentActions delivery={delivery} assignment={assignment} from={returnState.from} />
      </div>
    </article>
  );
}
