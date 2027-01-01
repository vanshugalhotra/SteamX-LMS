import { apiFetch } from '@/lib/api-client';
import type { Paginated } from '@/lib/pagination';
import { buildListSearchParams } from '@/lib/search-params';
import { DELIVERY_ENDPOINTS } from '@/features/deliveries/api/endpoints';
import type {
  CreateDeliveryPayload,
  DeliveryTeacher,
  DeliveryTeacherListParams,
  UpdateDeliveryLabelPayload,
} from '../model/types';
import type { Delivery, DeliveryStatus } from '@/features/deliveries/model/types';

/** POST /deliveries */
export function createDelivery(payload: CreateDeliveryPayload) {
  return apiFetch<Delivery>(DELIVERY_ENDPOINTS.list, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** PATCH /deliveries/:id */
export function updateDeliveryLabel(id: string, payload: UpdateDeliveryLabelPayload) {
  return apiFetch<Delivery>(DELIVERY_ENDPOINTS.byId(id), {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

/** PATCH /deliveries/:id/status */
export function updateDeliveryStatus(id: string, status: DeliveryStatus) {
  return apiFetch<Delivery>(DELIVERY_ENDPOINTS.status(id), {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

/** DELETE /deliveries/:id */
export function deleteDelivery(id: string) {
  return apiFetch<null>(DELIVERY_ENDPOINTS.byId(id), { method: 'DELETE' });
}

/** GET /deliveries/:id/teachers */
export function fetchDeliveryTeachers({ deliveryId, page, limit }: DeliveryTeacherListParams) {
  const search = buildListSearchParams(page, limit);
  return apiFetch<Paginated<DeliveryTeacher>>(
    `${DELIVERY_ENDPOINTS.teachers(deliveryId)}?${search.toString()}`,
  );
}

/** POST /deliveries/:id/teachers */
export function assignDeliveryTeacher(deliveryId: string, teacherId: string) {
  return apiFetch<DeliveryTeacher>(DELIVERY_ENDPOINTS.teachers(deliveryId), {
    method: 'POST',
    body: JSON.stringify({ teacherId }),
  });
}

/** DELETE /deliveries/:id/teachers/:teacherId */
export async function removeDeliveryTeacher(deliveryId: string, teacherId: string): Promise<void> {
  await apiFetch<undefined>(DELIVERY_ENDPOINTS.teacher(deliveryId, teacherId), {
    method: 'DELETE',
  });
}
