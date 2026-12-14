import { apiFetch } from '@/lib/api-client';
import type { Paginated } from '@/lib/pagination';
import { DELIVERY_ASSIGNMENT_ENDPOINTS } from './endpoints';
import type {
  CreateDeliveryAssignmentPayload,
  DeliveryAssignmentDetail,
  DeliveryAssignmentListParams,
  DeliveryAssignmentSummary,
  UpdateDeliveryAssignmentPayload,
} from '../model/types';

export function buildDeliveryAssignmentListSearchParams(params: DeliveryAssignmentListParams) {
  const search = new URLSearchParams({
    page: String(params.page),
    limit: String(params.limit),
  });
  if (params.status) search.set('status', params.status);
  return search;
}

export function fetchDeliveryAssignments(deliveryId: string, params: DeliveryAssignmentListParams) {
  const search = buildDeliveryAssignmentListSearchParams(params);
  return apiFetch<Paginated<DeliveryAssignmentSummary>>(
    `${DELIVERY_ASSIGNMENT_ENDPOINTS.list(deliveryId)}?${search.toString()}`,
  );
}

export function fetchDeliveryAssignment(deliveryId: string, assignmentId: string) {
  return apiFetch<DeliveryAssignmentDetail>(
    DELIVERY_ASSIGNMENT_ENDPOINTS.detail(deliveryId, assignmentId),
  );
}

export async function fetchAllDeliveryAssignments(
  deliveryId: string,
  status?: import('../model/types').DeliveryAssignmentStatus,
) {
  const pageSize = 100;
  const firstPage = await fetchDeliveryAssignments(deliveryId, {
    page: 1,
    limit: pageSize,
    ...(status ? { status } : {}),
  });
  const assignments = [...firstPage.items];
  const pageCount = Math.ceil(firstPage.total / firstPage.limit);

  for (let page = 2; page <= pageCount; page += 1) {
    const nextPage = await fetchDeliveryAssignments(deliveryId, {
      page,
      limit: pageSize,
      ...(status ? { status } : {}),
    });
    assignments.push(...nextPage.items);
  }

  return assignments;
}

export function createDeliveryAssignment(
  deliveryId: string,
  payload: CreateDeliveryAssignmentPayload,
) {
  return apiFetch<DeliveryAssignmentDetail>(DELIVERY_ASSIGNMENT_ENDPOINTS.list(deliveryId), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateDeliveryAssignment(
  deliveryId: string,
  assignmentId: string,
  payload: UpdateDeliveryAssignmentPayload,
) {
  return apiFetch<DeliveryAssignmentDetail>(
    DELIVERY_ASSIGNMENT_ENDPOINTS.detail(deliveryId, assignmentId),
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export function publishDeliveryAssignment(deliveryId: string, assignmentId: string) {
  return apiFetch<DeliveryAssignmentDetail>(
    DELIVERY_ASSIGNMENT_ENDPOINTS.publish(deliveryId, assignmentId),
    { method: 'POST' },
  );
}

export function unpublishDeliveryAssignment(deliveryId: string, assignmentId: string) {
  return apiFetch<DeliveryAssignmentDetail>(
    DELIVERY_ASSIGNMENT_ENDPOINTS.unpublish(deliveryId, assignmentId),
    { method: 'POST' },
  );
}

export function deleteDeliveryAssignment(deliveryId: string, assignmentId: string) {
  return apiFetch<null>(DELIVERY_ASSIGNMENT_ENDPOINTS.detail(deliveryId, assignmentId), {
    method: 'DELETE',
  });
}
