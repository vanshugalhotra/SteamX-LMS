import type { FilterOption } from '@/components/list/ListToolbar';
import type { DeliveryStatus } from '../model/types';

/** Fills the three-column card grid. */
export const DELIVERIES_PAGE_SIZE = 21;
/** The most students one enroll request accepts. */
export const MAX_DELIVERY_ENROLLMENT_BATCH_SIZE = 500;

export type DeliveryStatusFilter = DeliveryStatus | 'ALL';

export const DELIVERY_STATUS_FILTERS: FilterOption<DeliveryStatusFilter>[] = [
  { value: 'ALL', label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
];
