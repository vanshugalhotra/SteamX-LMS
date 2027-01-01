import type { FilterOption } from '@/components/list/ListToolbar';
import type { DeliverySort, DeliveryStatus } from '../model/types';

/** Fills the three-column card grid. */
export const DELIVERIES_PAGE_SIZE = 21;
/** Rows in the student and teacher tables of one delivery. */
export const DELIVERY_PEOPLE_PAGE_SIZE = 20;
/** The most students one enroll request accepts. */
export const MAX_DELIVERY_ENROLLMENT_BATCH_SIZE = 500;

export type DeliveryStatusFilter = DeliveryStatus | 'ALL';

export const DELIVERY_STATUS_FILTERS: FilterOption<DeliveryStatusFilter>[] = [
  { value: 'ALL', label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
];

/** The backend sorts each key in its natural direction. */
export const DELIVERY_SORT_OPTIONS: { value: DeliverySort; label: string }[] = [
  { value: 'created', label: 'Newest first' },
  { value: 'course', label: 'Course (A to Z)' },
  { value: 'label', label: 'Delivery name (A to Z)' },
  { value: 'year', label: 'Latest academic year' },
];
