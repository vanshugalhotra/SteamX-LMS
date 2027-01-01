import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { LIST_SEARCH_MAX_LENGTH } from '@/lib/use-url-list-params';
import { refreshAfterRefusal } from '@/lib/refresh-after-refusal';
import {
  createAssignmentTemplate,
  deleteAssignmentTemplate,
  updateAssignmentTemplate,
  updateAssignmentTemplateStatus,
} from './api/api';
import {
  fetchAllCourseAssignmentTemplates,
  fetchAssignmentTemplate,
  fetchAssignmentTemplates,
} from '@/features/assignments/api/api';
export { useAssignmentDefaults } from '@/features/assignments/queries';
import type {
  AssignmentTemplateListParams,
  CreateAssignmentTemplatePayload,
  UpdateAssignmentTemplatePayload,
} from '@/features/assignments/model/types';

export const assignmentTemplateKeys = {
  all: ['assignment-templates'] as const,
  list: (params: AssignmentTemplateListParams) =>
    [...assignmentTemplateKeys.all, 'list', params] as const,
  course: (courseId: string) => [...assignmentTemplateKeys.all, 'course', courseId] as const,
  detail: (id: string) => [...assignmentTemplateKeys.all, 'detail', id] as const,
};

export function assignmentTemplatesQueryOptions(params: AssignmentTemplateListParams) {
  return queryOptions({
    queryKey: assignmentTemplateKeys.list(params),
    queryFn: () => fetchAssignmentTemplates(params),
    placeholderData: keepPreviousData,
  });
}

export function useAssignmentTemplates(params: AssignmentTemplateListParams) {
  return useQuery(assignmentTemplatesQueryOptions(params));
}

export function useCourseAssignmentTemplates(courseId: string) {
  return useQuery({
    queryKey: assignmentTemplateKeys.course(courseId),
    queryFn: () => fetchAllCourseAssignmentTemplates(courseId),
    enabled: courseId !== '',
  });
}

export function useAssignmentTemplate(id: string) {
  return useQuery({
    queryKey: assignmentTemplateKeys.detail(id),
    queryFn: () => fetchAssignmentTemplate(id),
    enabled: id !== '',
  });
}

/**
 * A template of the course with exactly this title, for the duplicate warning. It is only a hint,
 * so callers ignore loading and errors.
 */
export function useSameTitleTemplate(title: string, courseId: string) {
  const { data } = useQuery({
    ...assignmentTemplatesQueryOptions({
      page: 1,
      limit: 20,
      courseId,
      q: title.slice(0, LIST_SEARCH_MAX_LENGTH),
    }),
    placeholderData: undefined,
    enabled: title !== '' && courseId !== '',
  });
  return data?.items.find((template) => template.title.toLowerCase() === title.toLowerCase());
}

function useInvalidateAssignmentTemplates() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: assignmentTemplateKeys.all });
}

export function useCreateAssignmentTemplate() {
  const invalidate = useInvalidateAssignmentTemplates();
  return useMutation({
    mutationFn: (payload: CreateAssignmentTemplatePayload) => createAssignmentTemplate(payload),
    onSuccess: invalidate,
  });
}

export function useUpdateAssignmentTemplate() {
  const invalidate = useInvalidateAssignmentTemplates();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateAssignmentTemplatePayload }) =>
      updateAssignmentTemplate(id, body),
    onSuccess: invalidate,
    onError: refreshAfterRefusal(invalidate),
  });
}

export function useDeleteAssignmentTemplate() {
  const invalidate = useInvalidateAssignmentTemplates();
  return useMutation({
    mutationFn: deleteAssignmentTemplate,
    onSuccess: invalidate,
    onError: refreshAfterRefusal(invalidate),
  });
}

export function useUpdateAssignmentTemplateStatus() {
  const invalidate = useInvalidateAssignmentTemplates();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED' }) =>
      updateAssignmentTemplateStatus(id, status),
    onSuccess: invalidate,
    onError: refreshAfterRefusal(invalidate),
  });
}
