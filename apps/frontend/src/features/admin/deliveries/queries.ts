import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { refreshAfterDelete } from '@/lib/refresh-after-delete';
import {
  assignDeliveryTeacher,
  createDelivery,
  deleteDelivery,
  fetchDeliveries,
  fetchDelivery,
  fetchDeliveryTeachers,
  fetchDeliveryEnrollments,
  enrollDeliveryStudents,
  removeDeliveryTeacher,
  removeDeliveryStudent,
  updateDeliveryLabel,
  updateDeliveryStatus,
} from './api/api';
import { subscriptionKeys } from '@/features/admin/subscriptions/queries';
import { deliveryReadKeys, useRefreshAfterRefusal } from '@/features/deliveries/queries';
import { teacherDashboardKeys } from '@/features/teacher/dashboard/queries';
import type {
  CreateDeliveryPayload,
  DeliveryEnrollmentListParams,
  DeliveryListParams,
  DeliveryStatus,
  DeliveryTeacherListParams,
  EnrollDeliveryStudentsPayload,
  UpdateDeliveryLabelPayload,
} from './model/types';

export const deliveryKeys = {
  all: ['deliveries'] as const,
  list: (params: DeliveryListParams) => [...deliveryKeys.all, 'list', params] as const,
  detail: (id: string) => [...deliveryKeys.all, 'detail', id] as const,
  teachers: (params: DeliveryTeacherListParams) =>
    [...deliveryKeys.all, 'teachers', params] as const,
  enrollments: (params: DeliveryEnrollmentListParams) =>
    [...deliveryKeys.all, 'enrollments', params] as const,
};

export function deliveriesQueryOptions(params: DeliveryListParams) {
  return queryOptions({
    queryKey: deliveryKeys.list(params),
    queryFn: () => fetchDeliveries(params),
    placeholderData: keepPreviousData,
  });
}

export function useDeliveries(params: DeliveryListParams) {
  return useQuery(deliveriesQueryOptions(params));
}

export function useDelivery(id: string) {
  return useQuery({
    queryKey: deliveryKeys.detail(id),
    queryFn: () => fetchDelivery(id),
    enabled: id !== '',
  });
}

export function useDeliveryTeachers(params: DeliveryTeacherListParams) {
  return useQuery({
    queryKey: deliveryKeys.teachers(params),
    queryFn: () => fetchDeliveryTeachers(params),
    enabled: params.deliveryId !== '',
  });
}

export function useDeliveryEnrollments(params: DeliveryEnrollmentListParams, enabled = true) {
  return useQuery({
    queryKey: deliveryKeys.enrollments(params),
    queryFn: () => fetchDeliveryEnrollments(params),
    enabled: enabled && params.deliveryId !== '',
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

/** Lists and the delivery itself carry its teachers and student count. */
function useInvalidateDeliverySummary() {
  const queryClient = useQueryClient();
  return (deliveryId: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: [...deliveryKeys.all, 'list'] }),
      queryClient.invalidateQueries({ queryKey: deliveryKeys.detail(deliveryId) }),
    ]);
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

function useInvalidateDeliveryEnrollments() {
  const queryClient = useQueryClient();
  const invalidateSummary = useInvalidateDeliverySummary();
  return (deliveryId: string) =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: [...deliveryKeys.all, 'enrollments', { deliveryId }],
      }),
      queryClient.invalidateQueries({
        queryKey: deliveryReadKeys.enrollableStudents(deliveryId),
      }),
      queryClient.invalidateQueries({ queryKey: deliveryReadKeys.studentProgress(deliveryId) }),
      queryClient.invalidateQueries({ queryKey: teacherDashboardKeys.all }),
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

export function useEnrollDeliveryStudents() {
  const invalidate = useInvalidateDeliveryEnrollments();
  const refreshAfterRefusal = useRefreshAfterRefusal();
  return useMutation({
    mutationFn: ({
      deliveryId,
      body,
    }: {
      deliveryId: string;
      body: EnrollDeliveryStudentsPayload;
    }) => enrollDeliveryStudents(deliveryId, body),
    onSuccess: (_data, variables) => invalidate(variables.deliveryId),
    onError: refreshAfterRefusal,
  });
}

export function useRemoveDeliveryStudent() {
  const invalidate = useInvalidateDeliveryEnrollments();
  const refreshAfterRefusal = useRefreshAfterRefusal();
  return useMutation({
    mutationFn: ({ deliveryId, studentId }: { deliveryId: string; studentId: string }) =>
      removeDeliveryStudent(deliveryId, studentId),
    onSuccess: (_data, variables) => invalidate(variables.deliveryId),
    onError: refreshAfterRefusal,
  });
}

export {
  deliveryReleaseOutlineQueryOptions,
  useDeliveryReleaseOutline,
  useReleaseDeliveryLesson,
  useReleaseDeliveryModule,
  useUnreleaseDeliveryModule,
  useUnreleaseDeliveryLesson,
} from '@/features/deliveries/queries';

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
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateDeliveryLabelPayload }) =>
      updateDeliveryLabel(id, body),
    onSuccess: invalidate,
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
