import { addDays, daysBetween, todayInIndia } from '@/lib/india-date';
import type { Subscription } from './types';

/** Same window as "Expiring subscriptions" on the dashboard. */
const ENDING_SOON_DAYS = 30;

/** The next term starts the day after this one ends, so access never stops. */
export function isRenewedWithoutGap({ endDate, nextTerm }: Subscription) {
  return nextTerm?.startDate === addDays(endDate, 1);
}

/** Days until access stops, or null when that is not soon. 0 means today is the last day. */
export function getDaysLeft(subscription: Subscription) {
  if (subscription.status !== 'ACTIVE' || isRenewedWithoutGap(subscription)) return null;
  const daysLeft = daysBetween(todayInIndia(), subscription.endDate);
  return daysLeft <= ENDING_SOON_DAYS ? daysLeft : null;
}

/** The day after the last known term, or today when that day has already passed. */
export function getRenewalStart(subscription: Subscription) {
  const next = addDays((subscription.nextTerm ?? subscription).endDate, 1);
  const today = todayInIndia();
  return next > today ? next : today;
}
