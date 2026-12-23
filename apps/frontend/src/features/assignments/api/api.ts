import { apiFetch } from '@/lib/api-client';
import type {
  AssignmentDefaults,
  AssignmentTemplate,
  AssignmentTemplateListParams,
  AssignmentTemplateListResponse,
} from '../model/types';
import { ASSIGNMENT_DEFAULTS_ENDPOINT, ASSIGNMENT_TEMPLATE_ENDPOINTS } from './endpoints';

export function buildAssignmentTemplateListSearchParams(params: AssignmentTemplateListParams) {
  const search = new URLSearchParams({
    page: String(params.page),
    limit: String(params.limit),
  });
  if (params.courseId) search.set('courseId', params.courseId);
  if (params.moduleId) search.set('moduleId', params.moduleId);
  if (params.lessonId) search.set('lessonId', params.lessonId);
  if (params.status) search.set('status', params.status);
  if (params.q) search.set('q', params.q);
  if (params.sort) search.set('sort', params.sort);
  return search;
}

export function fetchAssignmentTemplates(params: AssignmentTemplateListParams) {
  const search = buildAssignmentTemplateListSearchParams(params);
  return apiFetch<AssignmentTemplateListResponse>(
    `${ASSIGNMENT_TEMPLATE_ENDPOINTS.list}?${search.toString()}`,
  );
}

export async function fetchAllActiveAssignmentTemplates(courseId: string) {
  const limit = 100;
  const params = { page: 1, limit, courseId, status: 'ACTIVE' as const };
  const firstPage = await fetchAssignmentTemplates(params);
  const templates = [...firstPage.items];
  const pageCount = Math.ceil(firstPage.total / firstPage.limit);
  for (let page = 2; page <= pageCount; page += 1) {
    const nextPage = await fetchAssignmentTemplates({ ...params, page });
    templates.push(...nextPage.items);
  }
  return templates;
}

export function fetchAssignmentTemplate(id: string) {
  return apiFetch<AssignmentTemplate>(ASSIGNMENT_TEMPLATE_ENDPOINTS.byId(id));
}

export function fetchAssignmentDefaults() {
  return apiFetch<AssignmentDefaults>(ASSIGNMENT_DEFAULTS_ENDPOINT);
}
