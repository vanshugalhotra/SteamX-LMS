import { apiFetch } from '@/lib/api-client';
import { buildListSearchParams } from '@/lib/search-params';
import type {
  AssignmentDefaults,
  AssignmentTemplate,
  AssignmentTemplateListParams,
  AssignmentTemplateListResponse,
} from '../model/types';
import { ASSIGNMENT_DEFAULTS_ENDPOINT, ASSIGNMENT_TEMPLATE_ENDPOINTS } from './endpoints';

export function buildAssignmentTemplateListSearchParams(params: AssignmentTemplateListParams) {
  return buildListSearchParams(params.page, params.limit, {
    courseId: params.courseId,
    moduleId: params.moduleId,
    lessonId: params.lessonId,
    status: params.status,
    q: params.q,
    sort: params.sort,
  });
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
