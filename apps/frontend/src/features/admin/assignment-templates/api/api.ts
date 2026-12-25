import { apiFetch } from '@/lib/api-client';
import {
  buildAssignmentTemplateListSearchParams,
  fetchAssignmentDefaults,
  fetchAssignmentTemplate,
  fetchAssignmentTemplates,
} from '@/features/assignments/api/api';
import { ASSIGNMENT_TEMPLATE_ENDPOINTS } from './endpoints';
import type { AssignmentTemplateStatus, AssignmentTemplateSummary } from '../model/types';
import type {
  CreateAssignmentTemplatePayload,
  UpdateAssignmentTemplatePayload,
} from '../model/types';

export {
  buildAssignmentTemplateListSearchParams,
  fetchAssignmentDefaults,
  fetchAssignmentTemplate,
  fetchAssignmentTemplates,
};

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

/** DELETE /assignment-templates/:id */
export function deleteAssignmentTemplate(id: string) {
  return apiFetch<null>(ASSIGNMENT_TEMPLATE_ENDPOINTS.byId(id), { method: 'DELETE' });
}

/** PATCH /assignment-templates/:id/status */
export function updateAssignmentTemplateStatus(id: string, status: AssignmentTemplateStatus) {
  return apiFetch<AssignmentTemplateSummary>(ASSIGNMENT_TEMPLATE_ENDPOINTS.status(id), {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}
