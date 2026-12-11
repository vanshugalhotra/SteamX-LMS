import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { fetchAssignmentTemplates } from './api/api';
import type { AssignmentTemplateListParams } from './model/types';

export const assignmentTemplateKeys = {
  all: ['assignment-templates'] as const,
  list: (params: AssignmentTemplateListParams) =>
    [...assignmentTemplateKeys.all, 'list', params] as const,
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
