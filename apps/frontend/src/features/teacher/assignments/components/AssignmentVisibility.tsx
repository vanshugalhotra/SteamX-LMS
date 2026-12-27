import { Eye, EyeOff, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import type { Delivery } from '@/features/deliveries/model/types';
import { PATHS } from '@/lib/paths';
import type { DeliveryAssignmentSummary } from '../model/types';

/** Whether students can see the assignment now. Open is not enough: its lesson must be released. */
export function AssignmentVisibility({
  delivery,
  assignment,
}: {
  delivery: Delivery;
  assignment: DeliveryAssignmentSummary;
}) {
  if (assignment.status !== 'PUBLISHED' || isDeliveryBlocked(delivery)) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <EyeOff className="size-3.5" aria-hidden="true" />
        {assignment.status === 'DRAFT'
          ? 'Hidden from students until published'
          : 'Hidden from students'}
      </span>
    );
  }
  if (!assignment.anchorReleased) {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5 font-medium text-warning-ink">
        <TriangleAlert className="size-3.5" aria-hidden="true" />
        Not visible yet:{' '}
        {assignment.lessonId ? 'lesson not released' : 'no lesson in this module is released'}
        <Link to={PATHS.teacher.delivery(delivery.id)} className="underline underline-offset-2">
          Go to lessons
        </Link>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 font-medium text-teal-700">
      <Eye className="size-3.5" aria-hidden="true" />
      Visible to students
    </span>
  );
}
