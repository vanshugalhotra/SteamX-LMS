/** Explains once, at the top of a teacher page, why changes to the delivery are not possible. */
import { Alert } from '@/components/ui/alert';
import type { Delivery } from '../model/types';

const STILL_POSSIBLE =
  "You can still see students and their progress, but you can't release lessons, change assignments, enroll students or grade.";

export function DeliveryBlockedNotice({
  delivery,
  note,
}: {
  delivery: Pick<Delivery, 'status' | 'subscriptionActive'>;
  /** What the block means for this page. */
  note?: string;
}) {
  let reason: string;
  let nextStep: string;
  if (delivery.status !== 'ACTIVE') {
    reason = 'This delivery is inactive.';
    nextStep = 'Ask your STEAMX admin to activate it.';
  } else if (!delivery.subscriptionActive) {
    reason = 'This school has no current subscription for this course.';
    nextStep = 'Ask your STEAMX admin to renew it.';
  } else {
    return null;
  }

  return (
    <Alert variant="warning">
      <p>
        {reason} {STILL_POSSIBLE} {nextStep}
      </p>
      {note && <p className="mt-1">{note}</p>}
    </Alert>
  );
}
