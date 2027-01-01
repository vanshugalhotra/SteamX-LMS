import {
  DELIVERY_ENROLLMENT_STATUS_FILTERS,
  type DeliveryEnrollmentStatusFilter,
} from './config/delivery-students.config';
import { useDeliveryEnrollments } from './queries';

/** Adds totals to the status tabs. They don't follow the search text. */
export function useEnrollmentStatusTabs(
  deliveryId: string,
  current: DeliveryEnrollmentStatusFilter,
) {
  const params = { deliveryId, page: 1, limit: 1 };
  // The counts are a bonus: a tab whose count fails to load simply shows none.
  const totals: Record<DeliveryEnrollmentStatusFilter, number | undefined> = {
    ACTIVE: useDeliveryEnrollments({ ...params, status: 'ACTIVE' }).data?.total,
    REMOVED: useDeliveryEnrollments({ ...params, status: 'REMOVED' }).data?.total,
    COMPLETED: useDeliveryEnrollments({ ...params, status: 'COMPLETED' }).data?.total,
    ALL: useDeliveryEnrollments(params).data?.total,
  };
  return DELIVERY_ENROLLMENT_STATUS_FILTERS.filter(
    // Nothing in the app completes an enrollment yet, so this tab would always be empty.
    ({ value }) => value !== 'COMPLETED' || current === 'COMPLETED' || Boolean(totals.COMPLETED),
  ).map((filter) => ({ ...filter, count: totals[filter.value] }));
}
