import { apiFetch } from '@/lib/api-client';
import type { Paginated } from '@/lib/pagination';
import { LEARNING_ENDPOINTS } from './endpoints';
import type { StudentLearningCourse } from '../model/types';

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
