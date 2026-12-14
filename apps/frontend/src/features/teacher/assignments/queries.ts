import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { studentCourseKeys, studentDeliveryKeys } from '@/features/student/queries';
import {
  createDeliveryAssignment,
  deleteDeliveryAssignment,
  fetchDeliveryAssignment,
  fetchDeliveryAssignments,
  publishDeliveryAssignment,
  unpublishDeliveryAssignment,
  updateDeliveryAssignment,
} from './api/api';
import type {
  CreateDeliveryAssignmentPayload,
  DeliveryAssignmentListParams,
  UpdateDeliveryAssignmentPayload,
} from './model/types';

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

function useAssignmentMutationInvalidation() {
  const queryClient = useQueryClient();
  return (deliveryId: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: teacherAssignmentKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['deliveries', 'detail', deliveryId] }),
      queryClient.invalidateQueries({ queryKey: studentDeliveryKeys.outline(deliveryId) }),
      queryClient.invalidateQueries({ queryKey: studentDeliveryKeys.progress(deliveryId) }),
      queryClient.invalidateQueries({ queryKey: studentCourseKeys.all }),
    ]);
}

export function useCreateDeliveryAssignment() {
  const invalidate = useAssignmentMutationInvalidation();
  return useMutation({
    mutationFn: ({
      deliveryId,
      payload,
    }: {
      deliveryId: string;
      payload: CreateDeliveryAssignmentPayload;
    }) => createDeliveryAssignment(deliveryId, payload),
    onSuccess: (_data, variables) => invalidate(variables.deliveryId),
  });
}

export function useUpdateDeliveryAssignment() {
  const invalidate = useAssignmentMutationInvalidation();
  return useMutation({
    mutationFn: ({
      deliveryId,
      assignmentId,
      payload,
    }: {
      deliveryId: string;
      assignmentId: string;
      payload: UpdateDeliveryAssignmentPayload;
    }) => updateDeliveryAssignment(deliveryId, assignmentId, payload),
    onSuccess: (_data, variables) => invalidate(variables.deliveryId),
  });
}

export function usePublishDeliveryAssignment() {
  const invalidate = useAssignmentMutationInvalidation();
  return useMutation({
    mutationFn: ({ deliveryId, assignmentId }: { deliveryId: string; assignmentId: string }) =>
      publishDeliveryAssignment(deliveryId, assignmentId),
    onSuccess: (_data, variables) => invalidate(variables.deliveryId),
  });
}

export function useUnpublishDeliveryAssignment() {
  const invalidate = useAssignmentMutationInvalidation();
  return useMutation({
    mutationFn: ({ deliveryId, assignmentId }: { deliveryId: string; assignmentId: string }) =>
      unpublishDeliveryAssignment(deliveryId, assignmentId),
    onSuccess: (_data, variables) => invalidate(variables.deliveryId),
  });
}

export function useDeleteDeliveryAssignment() {
  const invalidate = useAssignmentMutationInvalidation();
  return useMutation({
    mutationFn: ({ deliveryId, assignmentId }: { deliveryId: string; assignmentId: string }) =>
      deleteDeliveryAssignment(deliveryId, assignmentId),
    onSuccess: (_data, variables) => invalidate(variables.deliveryId),
  });
}
