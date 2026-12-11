import { apiFetch } from '@/lib/api-client';
import { ASSIGNMENT_TEMPLATE_ENDPOINTS } from './endpoints';
import type { AssignmentTemplateListParams, AssignmentTemplateListResponse } from '../model/types';

export function buildAssignmentTemplateListSearchParams(params: AssignmentTemplateListParams) {
  const search = new URLSearchParams({
    page: String(params.page),
    limit: String(params.limit),
  });
  if (params.courseId) search.set('courseId', params.courseId);
  if (params.moduleId) search.set('moduleId', params.moduleId);
  if (params.lessonId) search.set('lessonId', params.lessonId);
  if (params.status) search.set('status', params.status);
  return search;
}

/** GET /assignment-templates. The list response intentionally contains no blueprint data. */
export function fetchAssignmentTemplates(params: AssignmentTemplateListParams) {
  const search = buildAssignmentTemplateListSearchParams(params);
  return apiFetch<AssignmentTemplateListResponse>(
    `${ASSIGNMENT_TEMPLATE_ENDPOINTS.list}?${search.toString()}`,
  );
}
