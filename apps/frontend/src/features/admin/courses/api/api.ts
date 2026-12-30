import { apiFetch } from '@/lib/api-client';
import type { Paginated } from '@/lib/pagination';
import { buildListSearchParams } from '@/lib/search-params';
import { COURSE_ENDPOINTS } from './endpoints';
import type {
  Course,
  CourseListItem,
  CourseListParams,
  CourseOutline,
  CreateCoursePayload,
  UpdateCoursePayload,
} from '../model/types';
import type { ContentStatus } from '@/lib/content-status';

export function buildCourseListSearchParams(params: CourseListParams) {
  return buildListSearchParams(params.page, params.limit, {
    q: params.q,
    status: params.status,
    sort: params.sort,
  });
}

/** GET /courses */
export function fetchCourses(params: CourseListParams) {
  const search = buildCourseListSearchParams(params);
  return apiFetch<Paginated<CourseListItem>>(`${COURSE_ENDPOINTS.list}?${search.toString()}`);
}

/** GET /courses/:id */
export function fetchCourse(id: string) {
  return apiFetch<Course>(COURSE_ENDPOINTS.byId(id));
}

/** GET /courses/:id/outline */
export function fetchCourseOutline(id: string) {
  return apiFetch<CourseOutline>(COURSE_ENDPOINTS.outline(id));
}

/** POST /courses */
export function createCourse(payload: CreateCoursePayload) {
  return apiFetch<Course>(COURSE_ENDPOINTS.list, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** PATCH /courses/:id */
export function updateCourse(id: string, payload: UpdateCoursePayload) {
  return apiFetch<Course>(COURSE_ENDPOINTS.byId(id), {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

/** PATCH /courses/:id/status */
export function updateCourseStatus(id: string, status: ContentStatus) {
  return apiFetch<Course>(COURSE_ENDPOINTS.status(id), {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

/** DELETE /courses/:id */
export function deleteCourse(id: string) {
  return apiFetch<null>(COURSE_ENDPOINTS.byId(id), { method: 'DELETE' });
}
