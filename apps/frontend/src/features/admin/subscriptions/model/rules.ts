import { courseThumbnailKey } from '@/components/course/course-thumbnails';
import { formatDayMonthYear } from '@/lib/date-helper';
import { addDays, daysBetween, todayInIndia } from '@/lib/india-date';
import { plural } from '@/lib/plural';
import type { Subscription, SubscriptionStatus } from './types';

/** The dated part of a subscription. A form has this much before anything is saved. */
export type SubscriptionTerm = Pick<Subscription, 'status' | 'startDate' | 'endDate' | 'nextTerm'>;

/** The picture of its course, the same one as on the course's own card. */
export function subscriptionThumbnail({ courseId, courseThumbnail }: Subscription) {
  return courseThumbnailKey({ id: courseId, thumbnail: courseThumbnail });
}

/** Same window as "Expiring subscriptions" on the dashboard. */
const ENDING_SOON_DAYS = 30;

/** The next term starts the day after this one ends, so access never stops. */
export function isRenewedWithoutGap({
  endDate,
  nextTerm,
}: Pick<SubscriptionTerm, 'endDate' | 'nextTerm'>) {
  return nextTerm?.startDate === addDays(endDate, 1);
}

/** The status the backend will give a term with these dates. */
export function getTermStatus(startDate: string, endDate: string): SubscriptionStatus {
  const today = todayInIndia();
  if (startDate > today) return 'UPCOMING';
  return endDate < today ? 'EXPIRED' : 'ACTIVE';
}

/** Days until access stops, or null when that is not soon. 0 means today is the last day. */
export function getDaysLeft(subscription: SubscriptionTerm) {
  if (subscription.status !== 'ACTIVE' || isRenewedWithoutGap(subscription)) return null;
  const daysLeft = daysBetween(todayInIndia(), subscription.endDate);
  return daysLeft <= ENDING_SOON_DAYS ? daysLeft : null;
}

/** Where today falls in the term, in words. */
export function describeTermTiming(subscription: SubscriptionTerm) {
  const { status, startDate, endDate, nextTerm } = subscription;
  const today = todayInIndia();
  if (status === 'UPCOMING') return `Starts in ${plural(daysBetween(today, startDate), 'day')}`;
  if (status === 'EXPIRED') return `Ended ${plural(daysBetween(endDate, today), 'day')} ago`;
  // Access does not stop at the end date, so a countdown would worry people for nothing.
  if (nextTerm && isRenewedWithoutGap(subscription)) {
    return `Renewed until ${formatDayMonthYear(nextTerm.endDate)}`;
  }
  const daysLeft = daysBetween(today, endDate);
  return daysLeft === 0 ? 'Ends today' : `${plural(daysLeft, 'day')} left`;
}

/** How much of the term has passed, from 0 to 100. */
export function getTermProgress({ status, startDate, endDate }: SubscriptionTerm) {
  if (status === 'UPCOMING') return 0;
  const length = daysBetween(startDate, endDate);
  // A one-day term has no length to divide by.
  if (status === 'EXPIRED' || length === 0) return 100;
  return (daysBetween(startDate, todayInIndia()) / length) * 100;
}

/** The day after the last known term, or today when that day has already passed. */
export function getRenewalStart(subscription: Subscription) {
  const next = addDays((subscription.nextTerm ?? subscription).endDate, 1);
  const today = todayInIndia();
  return next > today ? next : today;
}
