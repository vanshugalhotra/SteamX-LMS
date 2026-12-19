import { apiFetch } from '@/lib/api-client';
import type { Paginated } from '@/lib/pagination';
import { LEARNING_ENDPOINTS } from './endpoints';
import type {
  StudentLearningCourse,
  StudentLearningLessonCompletion,
  StudentLearningLessonAssetAccess,
  StudentLearningLessonContent,
  StudentLearningOutline,
  StudentLearningProgress,
  StudentAssignmentGrades,
} from '../model/types';
import type {
  StudentAssignmentDetail,
  StudentAssignmentListParams,
  StudentAssignmentSummary,
  StudentAssignmentSubmission,
  StudentSubmissionPayload,
  StudentSubmissionUploadInstructions,
  StudentSubmissionFileDownload,
} from '../model/types';
import type {
  StudentDashboardAssignments,
  StudentDashboardCourse,
  StudentDashboardRecentGrades,
} from '../model/dashboard-types';
import { STUDENT_DASHBOARD_ENDPOINTS } from './endpoints';

export const STUDENT_COURSES_PAGE_SIZE = 20;

export function fetchStudentDashboardCourses() {
  return apiFetch<StudentDashboardCourse[]>(STUDENT_DASHBOARD_ENDPOINTS.courses);
}

export function fetchStudentDashboardAssignments() {
  return apiFetch<StudentDashboardAssignments>(STUDENT_DASHBOARD_ENDPOINTS.assignments);
}

export function fetchStudentDashboardRecentGrades() {
  return apiFetch<StudentDashboardRecentGrades>(STUDENT_DASHBOARD_ENDPOINTS.recentGrades);
}

/** GET /learning/courses; the API scopes results to the authenticated student. */
export function fetchStudentCourses(page = 1) {
  const search = new URLSearchParams({
    page: String(page),
    limit: String(STUDENT_COURSES_PAGE_SIZE),
  });
  return apiFetch<Paginated<StudentLearningCourse>>(
    `${LEARNING_ENDPOINTS.courses}?${search.toString()}`,
  );
}

/** GET /learning/deliveries/:id/outline; returns only lessons visible to this student. */
export function fetchStudentDeliveryOutline(deliveryId: string) {
  return apiFetch<StudentLearningOutline>(LEARNING_ENDPOINTS.deliveryOutline(deliveryId));
}

/** GET /learning/deliveries/:id/grades; returns this student's graded work and server average. */
export function fetchStudentAssignmentGrades(deliveryId: string) {
  return apiFetch<StudentAssignmentGrades>(LEARNING_ENDPOINTS.deliveryGrades(deliveryId));
}

/** GET /learning/deliveries/:id/progress; returns this student's released-lesson progress. */
export function fetchStudentDeliveryProgress(deliveryId: string) {
  return apiFetch<StudentLearningProgress>(LEARNING_ENDPOINTS.deliveryProgress(deliveryId));
}

/** GET /learning/deliveries/:id/lessons/:lessonId/content; only student-visible lessons are served. */
export function fetchStudentLessonContent(deliveryId: string, lessonId: string) {
  return apiFetch<StudentLearningLessonContent>(
    LEARNING_ENDPOINTS.lessonContent(deliveryId, lessonId),
  );
}

/** PUT /learning/deliveries/:id/lessons/:lessonId/completion */
export function completeStudentLesson(deliveryId: string, lessonId: string) {
  return apiFetch<StudentLearningLessonCompletion>(
    LEARNING_ENDPOINTS.lessonCompletion(deliveryId, lessonId),
    { method: 'PUT' },
  );
}

/** GET /learning/deliveries/:id/lessons/:lessonId/assets/:assetId/access */
export function fetchStudentLessonAssetAccess(
  deliveryId: string,
  lessonId: string,
  assetId: string,
  signal?: AbortSignal,
) {
  const path = LEARNING_ENDPOINTS.lessonAssetAccess(deliveryId, lessonId, assetId);
  return signal
    ? apiFetch<StudentLearningLessonAssetAccess>(path, { signal })
    : apiFetch<StudentLearningLessonAssetAccess>(path);
}

export function buildStudentAssignmentListSearchParams(params: StudentAssignmentListParams) {
  const search = new URLSearchParams({
    page: String(params.page),
    limit: String(params.limit),
  });
  if (params.state) search.set('state', params.state);
  if (params.lessonId) search.set('lessonId', params.lessonId);
  if (params.moduleId) search.set('moduleId', params.moduleId);
  return search;
}

export function fetchStudentAssignments(deliveryId: string, params: StudentAssignmentListParams) {
  const search = buildStudentAssignmentListSearchParams(params);
  return apiFetch<Paginated<StudentAssignmentSummary>>(
    `${LEARNING_ENDPOINTS.deliveryAssignments(deliveryId)}?${search.toString()}`,
  );
}

export async function fetchAllStudentCourses() {
  const pageSize = STUDENT_COURSES_PAGE_SIZE;
  const firstPage = await fetchStudentCourses(1);
  const courses = [...firstPage.items];
  const pageCount = Math.ceil(firstPage.total / pageSize);
  for (let page = 2; page <= pageCount; page += 1) {
    const nextPage = await fetchStudentCourses(page);
    courses.push(...nextPage.items);
  }
  return courses;
}

export async function fetchAllStudentAssignments(
  deliveryId: string,
  state?: StudentAssignmentListParams['state'],
) {
  const pageSize = 100;
  const firstPage = await fetchStudentAssignments(deliveryId, {
    page: 1,
    limit: pageSize,
    ...(state ? { state } : {}),
  });
  const assignments = [...firstPage.items];
  const pageCount = Math.ceil(firstPage.total / firstPage.limit);
  for (let page = 2; page <= pageCount; page += 1) {
    const nextPage = await fetchStudentAssignments(deliveryId, {
      page,
      limit: pageSize,
      ...(state ? { state } : {}),
    });
    assignments.push(...nextPage.items);
  }
  return assignments;
}

export function fetchStudentAssignment(deliveryId: string, assignmentId: string) {
  return apiFetch<StudentAssignmentDetail>(
    LEARNING_ENDPOINTS.deliveryAssignmentDetail(deliveryId, assignmentId),
  );
}

export function submitStudentAssignment(
  deliveryId: string,
  assignmentId: string,
  payload: StudentSubmissionPayload,
) {
  return apiFetch<StudentAssignmentSubmission>(
    LEARNING_ENDPOINTS.deliveryAssignmentSubmission(deliveryId, assignmentId),
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  );
}

export function initializeStudentSubmissionUpload(
  deliveryId: string,
  assignmentId: string,
  itemId: string,
  payload: { filename: string; mimeType: string; sizeBytes: number },
) {
  return apiFetch<StudentSubmissionUploadInstructions>(
    LEARNING_ENDPOINTS.deliveryAssignmentSubmissionUpload(deliveryId, assignmentId, itemId),
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function fetchStudentSubmissionFileDownload(
  deliveryId: string,
  assignmentId: string,
  fileId: string,
) {
  return apiFetch<StudentSubmissionFileDownload>(
    LEARNING_ENDPOINTS.deliveryAssignmentSubmissionFileDownload(deliveryId, assignmentId, fileId),
  );
}
