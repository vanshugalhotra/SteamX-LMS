import { apiFetch } from '@/lib/api-client';
import { fetchAllPages } from '@/lib/pagination';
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

/** Every template of the course, in any status. */
export function fetchAllCourseAssignmentTemplates(courseId: string) {
  return fetchAllPages((page) =>
    fetchAssignmentTemplates({ page, limit: 100, courseId, sort: 'title' }),
  );
}

export function fetchAllActiveAssignmentTemplates(courseId: string) {
  return fetchAllPages((page) =>
    fetchAssignmentTemplates({ page, limit: 100, courseId, status: 'ACTIVE' }),
  );
}

export function fetchAssignmentTemplate(id: string) {
  return apiFetch<AssignmentTemplate>(ASSIGNMENT_TEMPLATE_ENDPOINTS.byId(id));
}

export function fetchAssignmentDefaults() {
  return apiFetch<AssignmentDefaults>(ASSIGNMENT_DEFAULTS_ENDPOINT);
}
