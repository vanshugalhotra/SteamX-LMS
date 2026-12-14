import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchDeliveryAssignment, fetchDeliveryAssignments } from './api/api';
import type { DeliveryAssignmentListParams } from './model/types';

export const teacherAssignmentKeys = {
  all: ['teacher-delivery-assignments'] as const,
  list: (deliveryId: string, params: DeliveryAssignmentListParams) =>
    [...teacherAssignmentKeys.all, 'list', deliveryId, params] as const,
  detail: (deliveryId: string, assignmentId: string) =>
    [...teacherAssignmentKeys.all, 'detail', deliveryId, assignmentId] as const,
};

export function useDeliveryAssignments(deliveryId: string, params: DeliveryAssignmentListParams) {
  return useQuery({
    queryKey: teacherAssignmentKeys.list(deliveryId, params),
    queryFn: () => fetchDeliveryAssignments(deliveryId, params),
    enabled: deliveryId !== '',
    placeholderData: keepPreviousData,
  });
}

export function useDeliveryAssignment(deliveryId: string, assignmentId: string) {
  return useQuery({
    queryKey: teacherAssignmentKeys.detail(deliveryId, assignmentId),
    queryFn: () => fetchDeliveryAssignment(deliveryId, assignmentId),
    enabled: deliveryId !== '' && assignmentId !== '',
  });
}
