import { Alert } from '@/components/ui/alert';
import { ButtonLink } from '@/components/ui/button-link';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import { PATHS } from '@/lib/paths';
import type { Delivery } from '@/features/deliveries/model/types';

/** Points to the other tab while it still has nobody in it. A delivery needs both to work. */
export function DeliverySetupHint({
  delivery,
  tab,
  state,
}: {
  delivery: Delivery;
  /** The tab that is open. */
  tab: 'teachers' | 'students';
  /** Kept, so the back link still opens the same list view. */
  state: unknown;
}) {
  // Nobody can be added now, and the page already says why.
  if (isDeliveryBlocked(delivery)) return null;
  const hasTeacher = delivery.activeTeachers.length > 0;

  if (tab === 'teachers' && hasTeacher && delivery.activeStudentCount === 0) {
    return (
      <Alert
        variant="info"
        action={
          <ButtonLink
            to={PATHS.admin.deliveryStudents(delivery.id)}
            state={state}
            variant="secondary"
            size="sm"
          >
            Add students
          </ButtonLink>
        }
      >
        The teacher is set. Next, add the students.
      </Alert>
    );
  }
  if (tab === 'students' && !hasTeacher) {
    return (
      <Alert
        variant="warning"
        action={
          <ButtonLink
            to={PATHS.admin.deliveryTeachers(delivery.id)}
            state={state}
            variant="secondary"
            size="sm"
          >
            Add a teacher
          </ButtonLink>
        }
      >
        No active teacher yet, so nobody can release lessons or grade work.
      </Alert>
    );
  }
  return null;
}
