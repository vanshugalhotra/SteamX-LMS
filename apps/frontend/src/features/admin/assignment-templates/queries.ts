import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { refreshAfterDelete } from '@/lib/refresh-after-delete';
import {
  createAssignmentTemplate,
  deleteAssignmentTemplate,
  fetchAssignmentTemplate,
  fetchAssignmentTemplates,
  updateAssignmentTemplate,
  updateAssignmentTemplateStatus,
} from './api/api';
export { useAssignmentDefaults } from '@/features/assignments/queries';
import type { AssignmentTemplateListParams } from './model/types';
import type {
  CreateAssignmentTemplatePayload,
  UpdateAssignmentTemplatePayload,
} from './model/types';

export const assignmentTemplateKeys = {
  all: ['assignment-templates'] as const,
  list: (params: AssignmentTemplateListParams) =>
    [...assignmentTemplateKeys.all, 'list', params] as const,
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

export function useAssignmentTemplate(id: string) {
  return useQuery({
    queryKey: assignmentTemplateKeys.detail(id),
    queryFn: () => fetchAssignmentTemplate(id),
    enabled: id !== '',
  });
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
  });
}

export function useDeleteAssignmentTemplate() {
  const invalidate = useInvalidateAssignmentTemplates();
  return useMutation({
    mutationFn: deleteAssignmentTemplate,
    ...refreshAfterDelete(invalidate),
  });
}

export function useUpdateAssignmentTemplateStatus() {
  const invalidate = useInvalidateAssignmentTemplates();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED' }) =>
      updateAssignmentTemplateStatus(id, status),
    onSuccess: invalidate,
  });
}
