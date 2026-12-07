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
} from '../model/types';

export const STUDENT_COURSES_PAGE_SIZE = 20;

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
) {
  return apiFetch<StudentLearningLessonAssetAccess>(
    LEARNING_ENDPOINTS.lessonAssetAccess(deliveryId, lessonId, assetId),
  );
}
