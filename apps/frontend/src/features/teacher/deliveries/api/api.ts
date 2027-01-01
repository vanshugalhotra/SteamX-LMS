import { fetchDeliveries } from '@/features/deliveries/api/api';
import type { DeliveryStatus } from '@/features/deliveries/model/types';
import { fetchAllPages } from '@/lib/pagination';

/** The largest page the API returns. */
const MAX_PAGE_SIZE = 100;

export function fetchAllTeacherDeliveries(status?: DeliveryStatus) {
  return fetchAllPages((page) =>
    fetchDeliveries({ page, limit: MAX_PAGE_SIZE, ...(status && { status }) }),
  );
}
