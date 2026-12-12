import { apiFetch } from '@/lib/api-client';
import { ASSIGNMENT_TEMPLATE_ENDPOINTS } from './endpoints';
import type {
  AssignmentDefaults,
  AssignmentTemplateListParams,
  AssignmentTemplateListResponse,
  AssignmentTemplateStatus,
  AssignmentTemplateSummary,
} from '../model/types';
import type {
  AssignmentTemplate,
  CreateAssignmentTemplatePayload,
  UpdateAssignmentTemplatePayload,
} from '../model/types';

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

/** GET /assignment-templates/:id */
export function fetchAssignmentTemplate(id: string) {
  return apiFetch<AssignmentTemplate>(ASSIGNMENT_TEMPLATE_ENDPOINTS.byId(id));
}

/** POST /assignment-templates */
export function createAssignmentTemplate(payload: CreateAssignmentTemplatePayload) {
  return apiFetch<AssignmentTemplateSummary>(ASSIGNMENT_TEMPLATE_ENDPOINTS.list, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** PATCH /assignment-templates/:id */
export function updateAssignmentTemplate(id: string, payload: UpdateAssignmentTemplatePayload) {
  return apiFetch<AssignmentTemplateSummary>(ASSIGNMENT_TEMPLATE_ENDPOINTS.byId(id), {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

/** PATCH /assignment-templates/:id/status */
export function updateAssignmentTemplateStatus(id: string, status: AssignmentTemplateStatus) {
  return apiFetch<AssignmentTemplateSummary>(ASSIGNMENT_TEMPLATE_ENDPOINTS.status(id), {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

/** GET /assignments/defaults */
export function fetchAssignmentDefaults() {
  return apiFetch<AssignmentDefaults>('/assignments/defaults');
}
