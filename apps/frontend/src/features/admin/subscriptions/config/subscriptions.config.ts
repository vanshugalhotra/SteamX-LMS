import type { SubscriptionSort, SubscriptionStatusFilter } from '../model/types';

export const SUBSCRIPTIONS_PAGE_SIZE = 6;

export const SUBSCRIPTION_STATUS_FILTERS: { value: SubscriptionStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'UPCOMING', label: 'Upcoming' },
  { value: 'EXPIRED', label: 'Expired' },
];

/** The backend sorts each key in its natural direction. */
export const SUBSCRIPTION_SORT_OPTIONS: { value: SubscriptionSort; label: string }[] = [
  { value: 'start', label: 'Start date (latest first)' },
  { value: 'end', label: 'End date (earliest first)' },
  { value: 'school', label: 'School (A to Z)' },
  { value: 'course', label: 'Course (A to Z)' },
];
