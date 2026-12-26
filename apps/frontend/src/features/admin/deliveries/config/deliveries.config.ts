import type { DeliverySort } from '@/features/deliveries/model/types';

export const DELIVERY_ASSIGNMENTS_PAGE_SIZE = 20;
export {
  DELIVERIES_PAGE_SIZE,
  DELIVERY_STATUS_FILTERS,
  MAX_DELIVERY_ENROLLMENT_BATCH_SIZE,
  type DeliveryStatusFilter,
} from '@/features/deliveries/config/deliveries.config';

/** The backend sorts each key in its natural direction. */
export const DELIVERY_SORT_OPTIONS: { value: DeliverySort; label: string }[] = [
  { value: 'created', label: 'Newest first' },
  { value: 'course', label: 'Course (A to Z)' },
  { value: 'label', label: 'Delivery name (A to Z)' },
  { value: 'year', label: 'Latest academic year' },
];
