/** Confirms an activation and says beforehand whether the subscription has room for it. */
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useSubscriptions } from '@/features/admin/subscriptions/queries';
import { PATHS, withParams } from '@/lib/paths';
import type { Delivery } from '@/features/deliveries/model/types';

interface ActivateDeliveryDialogProps {
  delivery: Delivery;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** Mount it only while it is open, so the check runs once per attempt. */
export function ActivateDeliveryDialog({
  delivery,
  pending,
  onConfirm,
  onClose,
}: ActivateDeliveryDialogProps) {
  const pair = { schoolId: delivery.schoolId, courseId: delivery.course.id };
  const { data, isPending: isChecking } = useSubscriptions({
    ...pair,
    status: 'ACTIVE',
    page: 1,
    limit: 1,
  });
  const link = (to: string, label: string) => (
    <Link to={to} onClick={onClose} className="font-medium text-primary-dark underline">
      {label}
    </Link>
  );

  // A failed check never blocks: the API decides when the admin confirms.
  let canActivate = !isChecking;
  let check: ReactNode = isChecking ? 'Checking the subscription…' : null;
  const subscription = data?.items.at(0);
  if (data && !subscription) {
    canActivate = false;
    check = (
      <>
        No current subscription for this course.{' '}
        {link(withParams(PATHS.admin.subscriptionNew, pair), 'Add subscription')}
      </>
    );
  } else if (subscription) {
    const used = subscription.activeDeliveries ?? 0;
    const limit = subscription.maxDeliveries;
    canActivate = used < limit;
    check = canActivate ? (
      `${String(used)} of ${String(limit)} deliveries in use.`
    ) : (
      <>
        {used} of {limit} in use. Deactivate another delivery or raise the limit.
        <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {link(
            withParams(PATHS.admin.deliveries, { ...pair, status: 'ACTIVE' }),
            'View active deliveries',
          )}
          {link(PATHS.admin.subscriptionEdit(subscription.id), 'Edit subscription')}
        </span>
      </>
    );
  }

  return (
    <ConfirmDialog
      open
      title={`Activate ${delivery.displayName}?`}
      description="Its teachers and students get access again."
      confirmLabel="Activate delivery"
      confirmDisabled={!canActivate}
      pending={pending}
      pendingLabel="Activating…"
      onConfirm={onConfirm}
      onCancel={() => {
        if (!pending) onClose();
      }}
    >
      {check && (
        <p role="status" className="text-sm text-neutral-700">
          {check}
        </p>
      )}
    </ConfirmDialog>
  );
}
