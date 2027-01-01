import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { refreshAfterDelete } from '@/lib/refresh-after-delete';
import {
  assignDeliveryTeacher,
  createDelivery,
  deleteDelivery,
  fetchDeliveryTeachers,
  removeDeliveryTeacher,
  updateDeliveryLabel,
  updateDeliveryStatus,
} from './api/api';
import { subscriptionKeys } from '@/features/admin/subscriptions/queries';
import {
  deliveryKeys,
  useInvalidateDeliverySummary,
  useRefreshAfterRefusal,
} from '@/features/deliveries/queries';
import type {
  CreateDeliveryPayload,
  DeliveryTeacherListParams,
  UpdateDeliveryLabelPayload,
} from './model/types';
import type { DeliveryStatus } from '@/features/deliveries/model/types';

export function useDeliveryTeachers(params: DeliveryTeacherListParams) {
  return useQuery({
    queryKey: [...deliveryKeys.all, 'teachers', params],
    queryFn: () => fetchDeliveryTeachers(params),
    enabled: params.deliveryId !== '',
  });
}

/** Subscriptions show how many active deliveries use them, so they refresh too. */
function useInvalidateDeliveries() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: deliveryKeys.all }),
      queryClient.invalidateQueries({ queryKey: subscriptionKeys.all }),
    ]);
}

/** Creating and activating also depend on subscription usage, which may be out of date. */
function useRefreshUsageAfterRefusal() {
  const queryClient = useQueryClient();
  const refreshAfterRefusal = useRefreshAfterRefusal();
  return (error: unknown) => {
    const refresh = refreshAfterRefusal(error);
    return (
      refresh &&
      Promise.all([refresh, queryClient.invalidateQueries({ queryKey: subscriptionKeys.all })])
    );
  };
}

function useInvalidateDeliveryTeachers() {
  const queryClient = useQueryClient();
  const invalidateSummary = useInvalidateDeliverySummary();
  return (deliveryId: string) =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: [...deliveryKeys.all, 'teachers', { deliveryId }],
      }),
      invalidateSummary(deliveryId),
    ]);
}

export function useAssignDeliveryTeacher() {
  const invalidate = useInvalidateDeliveryTeachers();
  const refreshAfterRefusal = useRefreshAfterRefusal();
  return useMutation({
    mutationFn: ({ deliveryId, teacherId }: { deliveryId: string; teacherId: string }) =>
      assignDeliveryTeacher(deliveryId, teacherId),
    onSuccess: (_data, variables) => invalidate(variables.deliveryId),
    onError: refreshAfterRefusal,
  });
}

export function useRemoveDeliveryTeacher() {
  const invalidate = useInvalidateDeliveryTeachers();
  const refreshAfterRefusal = useRefreshAfterRefusal();
  return useMutation({
    mutationFn: ({ deliveryId, teacherId }: { deliveryId: string; teacherId: string }) =>
      removeDeliveryTeacher(deliveryId, teacherId),
    onSuccess: (_data, variables) => invalidate(variables.deliveryId),
    onError: refreshAfterRefusal,
  });
}

export function useCreateDelivery() {
  const invalidate = useInvalidateDeliveries();
  const refreshAfterRefusal = useRefreshUsageAfterRefusal();
  return useMutation({
    mutationFn: (payload: CreateDeliveryPayload) => createDelivery(payload),
    onSuccess: invalidate,
    onError: refreshAfterRefusal,
  });
}

export function useUpdateDeliveryLabel() {
  const invalidate = useInvalidateDeliveries();
  const refreshAfterRefusal = useRefreshAfterRefusal();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateDeliveryLabelPayload }) =>
      updateDeliveryLabel(id, body),
    onSuccess: invalidate,
    onError: refreshAfterRefusal,
  });
}

export function useDeleteDelivery() {
  const invalidate = useInvalidateDeliveries();
  return useMutation({ mutationFn: deleteDelivery, ...refreshAfterDelete(invalidate) });
}

export function useUpdateDeliveryStatus() {
  const invalidate = useInvalidateDeliveries();
  const refreshAfterRefusal = useRefreshUsageAfterRefusal();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: DeliveryStatus }) =>
      updateDeliveryStatus(id, status),
    onSuccess: invalidate,
    onError: refreshAfterRefusal,
  });
}
