import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deliveryReadKeys } from '@/features/deliveries/queries';
import { studentCourseKeys, studentDeliveryKeys } from '@/features/student/queries';
import { teacherDashboardKeys } from '@/features/teacher/dashboard/queries';
import { API_ERROR_CODE, hasErrorCode } from '@/lib/api-errors';
import {
  createDeliveryAssignment,
  createDeliveryAssignmentFromTemplate,
  deleteDeliveryAssignment,
  fetchAllTeacherSubmissions,
  fetchDeliveryAssignment,
  fetchDeliveryAssignments,
  fetchTeacherSubmission,
  fetchTeacherSubmissions,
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
  TeacherSubmissionListParams,
  UpdateDeliveryAssignmentPayload,
} from './model/types';

export const teacherAssignmentKeys = {
  all: ['teacher-delivery-assignments'] as const,
  list: (deliveryId: string, params: DeliveryAssignmentListParams) =>
    [...teacherAssignmentKeys.all, 'list', deliveryId, params] as const,
  detail: (deliveryId: string, assignmentId: string) =>
    [...teacherAssignmentKeys.all, 'detail', deliveryId, assignmentId] as const,
  submissions: (deliveryId: string, assignmentId: string, params: TeacherSubmissionListParams) =>
    [...teacherAssignmentKeys.all, 'submissions', deliveryId, assignmentId, params] as const,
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

export function useDeliveryAssignment(deliveryId: string, assignmentId: string) {
  return useQuery({
    queryKey: teacherAssignmentKeys.detail(deliveryId, assignmentId),
    queryFn: () => fetchDeliveryAssignment(deliveryId, assignmentId),
    enabled: deliveryId !== '' && assignmentId !== '',
  });
}

export function useTeacherSubmissions(
  deliveryId: string,
  assignmentId: string,
  params: TeacherSubmissionListParams,
) {
  return useQuery({
    queryKey: teacherAssignmentKeys.submissions(deliveryId, assignmentId, params),
    queryFn: () => fetchTeacherSubmissions(deliveryId, assignmentId, params),
    enabled: deliveryId !== '' && assignmentId !== '',
  });
}

export function useAllTeacherSubmissions(
  deliveryId: string,
  assignmentId: string,
  state: 'GRADED',
) {
  return useQuery({
    queryKey: teacherAssignmentKeys.submissions(deliveryId, assignmentId, {
      page: 0,
      limit: 0,
      state,
    }),
    queryFn: () => fetchAllTeacherSubmissions(deliveryId, assignmentId, state),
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
          queryKey: [
            ...teacherAssignmentKeys.all,
            'submissions',
            variables.deliveryId,
            variables.assignmentId,
          ],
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
      queryClient.invalidateQueries({ queryKey: ['deliveries', 'detail', deliveryId] }),
      queryClient.invalidateQueries({ queryKey: deliveryReadKeys.studentProgress(deliveryId) }),
      queryClient.invalidateQueries({ queryKey: studentDeliveryKeys.outline(deliveryId) }),
      queryClient.invalidateQueries({ queryKey: studentDeliveryKeys.progress(deliveryId) }),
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
