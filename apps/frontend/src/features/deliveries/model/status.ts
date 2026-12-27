import type { Delivery } from './types';

/** One status for people to act on: an active delivery without a subscription does not work. */
export function getDeliveryStatus({
  status,
  subscriptionActive,
}: Pick<Delivery, 'status' | 'subscriptionActive'>) {
  if (status === 'INACTIVE') return { label: 'Inactive', variant: 'neutral' } as const;
  if (!subscriptionActive) {
    return { label: 'Blocked: no current subscription', variant: 'warning' } as const;
  }
  return { label: 'Active', variant: 'success' } as const;
}

/** The API refuses releases, assignment changes, enrolling and grading for a blocked delivery. */
export function isDeliveryBlocked({
  status,
  subscriptionActive,
}: Pick<Delivery, 'status' | 'subscriptionActive'>) {
  return status !== 'ACTIVE' || !subscriptionActive;
}
