import type { SubscriptionSort, SubscriptionStatusFilter } from '../model/types';

export const SUBSCRIPTIONS_PAGE_SIZE = 12;

/** The first option is the default. Links that need every term must pass `status=ALL`. */
export const SUBSCRIPTION_STATUS_FILTERS: { value: SubscriptionStatusFilter; label: string }[] = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'UPCOMING', label: 'Upcoming' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'ALL', label: 'All' },
];

/** The backend sorts each key in its natural direction. */
export const SUBSCRIPTION_SORT_OPTIONS: { value: SubscriptionSort; label: string }[] = [
  { value: 'end', label: 'End date (earliest first)' },
  { value: 'start', label: 'Start date (latest first)' },
  { value: 'school', label: 'School (A to Z)' },
  { value: 'course', label: 'Course (A to Z)' },
];
