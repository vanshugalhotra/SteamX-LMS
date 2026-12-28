import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { deliveryReadKeys } from '@/features/deliveries/queries';
import { studentCourseKeys, studentDeliveryKeys } from '@/features/student/queries';
import { teacherDashboardKeys } from '@/features/teacher/dashboard/queries';
import { API_ERROR_CODE, hasErrorCode } from '@/lib/api-errors';
import { refreshAfterRefusal } from '@/lib/refresh-after-refusal';
import {
  createDeliveryAssignment,
  createDeliveryAssignmentFromTemplate,
  deleteDeliveryAssignment,
  fetchAllDeliveryAssignments,
  fetchAllTeacherSubmissions,
  fetchDeliveryAssignment,
  fetchDeliveryAssignments,
  fetchTeacherSubmission,
  gradeTeacherSubmission,
  publishDeliveryAssignment,
  unpublishDeliveryAssignment,
  updateDeliveryAssignment,
} from './api/api';
import type {
  CreateDeliveryAssignmentPayload,
  CreateDeliveryAssignmentFromTemplatePayload,
  DeliveryAssignmentListParams,
  GradeTeacherSubmissionPayload,
  UpdateDeliveryAssignmentPayload,
} from './model/types';

export const teacherAssignmentKeys = {
  all: deliveryReadKeys.assignments,
  list: (deliveryId: string, params: DeliveryAssignmentListParams) =>
    [...teacherAssignmentKeys.all, 'list', deliveryId, params] as const,
  listAll: (deliveryId: string) =>
    [...teacherAssignmentKeys.all, 'list', deliveryId, 'all'] as const,
  detail: (deliveryId: string, assignmentId: string) =>
    [...teacherAssignmentKeys.all, 'detail', deliveryId, assignmentId] as const,
  submissions: (deliveryId: string, assignmentId: string) =>
    [...teacherAssignmentKeys.all, 'submissions', deliveryId, assignmentId] as const,
  submissionDetail: (deliveryId: string, assignmentId: string, submissionId: string) =>
    [
      ...teacherAssignmentKeys.all,
      'submission-detail',
      deliveryId,
      assignmentId,
      submissionId,
    ] as const,
};

export function useDeliveryAssignments(deliveryId: string, params: DeliveryAssignmentListParams) {
  return useQuery({
    queryKey: teacherAssignmentKeys.list(deliveryId, params),
    queryFn: () => fetchDeliveryAssignments(deliveryId, params),
    enabled: deliveryId !== '',
    placeholderData: keepPreviousData,
  });
}

/** Every assignment of a delivery, for pages that filter in the browser. */
export function allDeliveryAssignmentsQueryOptions(deliveryId: string) {
  return queryOptions({
    queryKey: teacherAssignmentKeys.listAll(deliveryId),
    queryFn: () => fetchAllDeliveryAssignments(deliveryId),
    enabled: deliveryId !== '',
  });
}

export function useDeliveryAssignment(deliveryId: string, assignmentId: string) {
  return useQuery({
    queryKey: teacherAssignmentKeys.detail(deliveryId, assignmentId),
    queryFn: () => fetchDeliveryAssignment(deliveryId, assignmentId),
    enabled: deliveryId !== '' && assignmentId !== '',
  });
}

/** Every student of the delivery, with or without a submission. */
export function useTeacherSubmissions(deliveryId: string, assignmentId: string) {
  return useQuery({
    queryKey: teacherAssignmentKeys.submissions(deliveryId, assignmentId),
    queryFn: () => fetchAllTeacherSubmissions(deliveryId, assignmentId),
    enabled: deliveryId !== '' && assignmentId !== '',
  });
}

export function useTeacherSubmission(
  deliveryId: string,
  assignmentId: string,
  submissionId: string,
) {
  return useQuery({
    queryKey: teacherAssignmentKeys.submissionDetail(deliveryId, assignmentId, submissionId),
    queryFn: () => fetchTeacherSubmission(deliveryId, assignmentId, submissionId),
    enabled: deliveryId !== '' && assignmentId !== '' && submissionId !== '',
  });
}

export function useGradeTeacherSubmission() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      deliveryId,
      assignmentId,
      submissionId,
      payload,
    }: {
      deliveryId: string;
      assignmentId: string;
      submissionId: string;
      payload: GradeTeacherSubmissionPayload;
    }) => gradeTeacherSubmission(deliveryId, assignmentId, submissionId, payload),
    onSuccess: (_data, variables) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: teacherAssignmentKeys.submissionDetail(
            variables.deliveryId,
            variables.assignmentId,
            variables.submissionId,
          ),
        }),
        queryClient.invalidateQueries({
          queryKey: teacherAssignmentKeys.submissions(variables.deliveryId, variables.assignmentId),
        }),
        // Graded counts live on the assignment, its lists and the dashboard.
        queryClient.invalidateQueries({
          queryKey: teacherAssignmentKeys.detail(variables.deliveryId, variables.assignmentId),
        }),
        queryClient.invalidateQueries({
          queryKey: [...teacherAssignmentKeys.all, 'list', variables.deliveryId],
        }),
        queryClient.invalidateQueries({ queryKey: teacherDashboardKeys.all }),
        queryClient.invalidateQueries({
          queryKey: deliveryReadKeys.studentProgress(variables.deliveryId),
        }),
      ]),
  });
}

function useAssignmentMutationInvalidation() {
  const queryClient = useQueryClient();
  return (deliveryId: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: teacherAssignmentKeys.all }),
      queryClient.invalidateQueries({ queryKey: deliveryReadKeys.detail(deliveryId) }),
      queryClient.invalidateQueries({ queryKey: deliveryReadKeys.studentProgress(deliveryId) }),
      queryClient.invalidateQueries({ queryKey: studentDeliveryKeys.outline(deliveryId) }),
      queryClient.invalidateQueries({ queryKey: studentCourseKeys.all }),
      queryClient.invalidateQueries({ queryKey: teacherDashboardKeys.all }),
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
    onError: (error, variables) =>
      hasErrorCode(error, API_ERROR_CODE.DUPLICATE_REQUEST)
        ? invalidate(variables.deliveryId)
        : undefined,
  });
}

export function useCreateDeliveryAssignmentFromTemplate() {
  const invalidate = useAssignmentMutationInvalidation();
  return useMutation({
    mutationFn: ({
      deliveryId,
      payload,
    }: {
      deliveryId: string;
      payload: CreateDeliveryAssignmentFromTemplatePayload;
    }) => createDeliveryAssignmentFromTemplate(deliveryId, payload),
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
    onError: (error, variables) =>
      refreshAfterRefusal(() => invalidate(variables.deliveryId))(error),
  });
}

export function usePublishDeliveryAssignment() {
  const invalidate = useAssignmentMutationInvalidation();
  return useMutation({
    mutationFn: ({ deliveryId, assignmentId }: { deliveryId: string; assignmentId: string }) =>
      publishDeliveryAssignment(deliveryId, assignmentId),
    onSuccess: (_data, variables) => invalidate(variables.deliveryId),
    onError: (error, variables) =>
      refreshAfterRefusal(() => invalidate(variables.deliveryId))(error),
  });
}

export function useUnpublishDeliveryAssignment() {
  const invalidate = useAssignmentMutationInvalidation();
  return useMutation({
    mutationFn: ({ deliveryId, assignmentId }: { deliveryId: string; assignmentId: string }) =>
      unpublishDeliveryAssignment(deliveryId, assignmentId),
    onSuccess: (_data, variables) => invalidate(variables.deliveryId),
    onError: (error, variables) =>
      refreshAfterRefusal(() => invalidate(variables.deliveryId))(error),
  });
}

export function useDeleteDeliveryAssignment() {
  const invalidate = useAssignmentMutationInvalidation();
  return useMutation({
    mutationFn: ({ deliveryId, assignmentId }: { deliveryId: string; assignmentId: string }) =>
      deleteDeliveryAssignment(deliveryId, assignmentId),
    onSuccess: (_data, variables) => invalidate(variables.deliveryId),
    onError: (error, variables) =>
      refreshAfterRefusal(() => invalidate(variables.deliveryId))(error),
  });
}
