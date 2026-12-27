import { apiFetch } from '@/lib/api-client';
import type { Paginated } from '@/lib/pagination';
import { buildListSearchParams } from '@/lib/search-params';
import { DELIVERY_ASSIGNMENT_ENDPOINTS, TEACHER_SUBMISSION_ENDPOINTS } from './endpoints';
import type {
  CreateDeliveryAssignmentPayload,
  CreateDeliveryAssignmentFromTemplatePayload,
  DeliveryAssignmentDetail,
  DeliveryAssignmentListParams,
  DeliveryAssignmentSummary,
  UpdateDeliveryAssignmentPayload,
  TeacherSubmissionDetail,
  TeacherSubmissionFileDownload,
  TeacherSubmissionListItem,
  TeacherSubmissionListParams,
  GradeTeacherSubmissionPayload,
} from '../model/types';

export function buildDeliveryAssignmentListSearchParams(params: DeliveryAssignmentListParams) {
  return buildListSearchParams(params.page, params.limit, {
    status: params.status,
    needsGrading: params.needsGrading ? 'true' : undefined,
    q: params.q,
    sort: params.sort,
  });
}

export function fetchDeliveryAssignments(deliveryId: string, params: DeliveryAssignmentListParams) {
  const search = buildDeliveryAssignmentListSearchParams(params);
  return apiFetch<Paginated<DeliveryAssignmentSummary>>(
    `${DELIVERY_ASSIGNMENT_ENDPOINTS.list(deliveryId)}?${search.toString()}`,
  );
}

export function fetchDeliveryAssignment(deliveryId: string, assignmentId: string) {
  return apiFetch<DeliveryAssignmentDetail>(
    DELIVERY_ASSIGNMENT_ENDPOINTS.detail(deliveryId, assignmentId),
  );
}

export async function fetchAllDeliveryAssignments(deliveryId: string) {
  const pageSize = 100;
  const firstPage = await fetchDeliveryAssignments(deliveryId, {
    page: 1,
    limit: pageSize,
  });
  const assignments = [...firstPage.items];
  const pageCount = Math.ceil(firstPage.total / firstPage.limit);

  for (let page = 2; page <= pageCount; page += 1) {
    const nextPage = await fetchDeliveryAssignments(deliveryId, {
      page,
      limit: pageSize,
    });
    assignments.push(...nextPage.items);
  }

  return assignments;
}

export function createDeliveryAssignment(
  deliveryId: string,
  payload: CreateDeliveryAssignmentPayload,
) {
  return apiFetch<DeliveryAssignmentDetail>(DELIVERY_ASSIGNMENT_ENDPOINTS.list(deliveryId), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createDeliveryAssignmentFromTemplate(
  deliveryId: string,
  payload: CreateDeliveryAssignmentFromTemplatePayload,
) {
  return apiFetch<DeliveryAssignmentDetail>(
    DELIVERY_ASSIGNMENT_ENDPOINTS.fromTemplate(deliveryId),
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function updateDeliveryAssignment(
  deliveryId: string,
  assignmentId: string,
  payload: UpdateDeliveryAssignmentPayload,
) {
  return apiFetch<DeliveryAssignmentDetail>(
    DELIVERY_ASSIGNMENT_ENDPOINTS.detail(deliveryId, assignmentId),
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}
export function publishDeliveryAssignment(deliveryId: string, assignmentId: string) {
  return apiFetch<DeliveryAssignmentDetail>(
    DELIVERY_ASSIGNMENT_ENDPOINTS.publish(deliveryId, assignmentId),
    { method: 'POST' },
  );
}

export function unpublishDeliveryAssignment(deliveryId: string, assignmentId: string) {
  return apiFetch<DeliveryAssignmentDetail>(
    DELIVERY_ASSIGNMENT_ENDPOINTS.unpublish(deliveryId, assignmentId),
    { method: 'POST' },
  );
}

export function deleteDeliveryAssignment(deliveryId: string, assignmentId: string) {
  return apiFetch<null>(DELIVERY_ASSIGNMENT_ENDPOINTS.detail(deliveryId, assignmentId), {
    method: 'DELETE',
  });
}

export function fetchTeacherSubmissions(
  deliveryId: string,
  assignmentId: string,
  params: TeacherSubmissionListParams,
) {
  const search = buildListSearchParams(params.page, params.limit);
  return apiFetch<Paginated<TeacherSubmissionListItem>>(
    `${TEACHER_SUBMISSION_ENDPOINTS.list(deliveryId, assignmentId)}?${search.toString()}`,
  );
}

/** The whole class: the grading page filters, sorts and counts in the browser. */
export async function fetchAllTeacherSubmissions(deliveryId: string, assignmentId: string) {
  const limit = 100;
  const firstPage = await fetchTeacherSubmissions(deliveryId, assignmentId, {
    page: 1,
    limit,
  });
  const submissions = [...firstPage.items];
  const pageCount = Math.ceil(firstPage.total / firstPage.limit);

  for (let page = 2; page <= pageCount; page += 1) {
    const nextPage = await fetchTeacherSubmissions(deliveryId, assignmentId, {
      page,
      limit,
    });
    submissions.push(...nextPage.items);
  }

  return submissions;
}

export function fetchTeacherSubmission(
  deliveryId: string,
  assignmentId: string,
  submissionId: string,
) {
  return apiFetch<TeacherSubmissionDetail>(
    TEACHER_SUBMISSION_ENDPOINTS.detail(deliveryId, assignmentId, submissionId),
  );
}

export function fetchTeacherSubmissionFileDownload(
  deliveryId: string,
  assignmentId: string,
  submissionId: string,
  fileId: string,
) {
  return apiFetch<TeacherSubmissionFileDownload>(
    TEACHER_SUBMISSION_ENDPOINTS.fileDownload(deliveryId, assignmentId, submissionId, fileId),
  );
}

export function gradeTeacherSubmission(
  deliveryId: string,
  assignmentId: string,
  submissionId: string,
  payload: GradeTeacherSubmissionPayload,
) {
  return apiFetch<TeacherSubmissionDetail>(
    `${TEACHER_SUBMISSION_ENDPOINTS.detail(deliveryId, assignmentId, submissionId)}/grade`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  );
}
