import { apiFetch } from '@/lib/api-client';
import { fetchAllPages, type Paginated } from '@/lib/pagination';
import { buildListSearchParams } from '@/lib/search-params';
import { MAX_DELIVERY_ENROLLMENT_BATCH_SIZE } from '../config/deliveries.config';
import { DELIVERY_ENDPOINTS } from './endpoints';
import type {
  Delivery,
  DeliveryEnrollment,
  DeliveryEnrollmentListParams,
  DeliveryGrades,
  DeliveryGradesPage,
  DeliveryListParams,
  EnrollableStudent,
  EnrollableStudentListParams,
  EnrollDeliveryStudentsPayload,
  EnrollmentCounts,
  LessonReleaseResponse,
  ModuleReleaseResponse,
  ReleaseOutlineResponse,
  StudentProgress,
  StudentProgressDetail,
  StudentProgressListParams,
} from '../model/types';

/** The largest page the API returns. */
const MAX_PAGE_SIZE = 100;

export function buildDeliveryListSearchParams(params: DeliveryListParams) {
  return buildListSearchParams(params.page, params.limit, {
    q: params.q,
    schoolId: params.schoolId,
    courseId: params.courseId,
    teacherId: params.teacherId,
    academicYear: params.academicYear,
    status: params.status,
    sort: params.sort,
  });
}

/** GET /deliveries */
export function fetchDeliveries(params: DeliveryListParams) {
  const search = buildDeliveryListSearchParams(params);
  return apiFetch<Paginated<Delivery>>(`${DELIVERY_ENDPOINTS.list}?${search.toString()}`);
}

/** GET /deliveries/:id; server-side school and teacher assignment scope is enforced. */
export function fetchDelivery(id: string) {
  return apiFetch<Delivery>(DELIVERY_ENDPOINTS.byId(id));
}

/** GET /deliveries/:id/enrollable-students (teacher-accessible; /users is admin-only). */
export function fetchEnrollableStudents({
  deliveryId,
  page,
  limit,
  q,
  classSectionId,
}: EnrollableStudentListParams) {
  const search = buildListSearchParams(page, limit, { q, classSectionId });
  return apiFetch<Paginated<EnrollableStudent>>(
    `${DELIVERY_ENDPOINTS.enrollableStudents(deliveryId)}?${search.toString()}`,
  );
}

/** Every student of one class who can be enrolled, up to what one enroll request accepts. */
export async function fetchEnrollableClass(deliveryId: string, classSectionId: string) {
  const students: EnrollableStudent[] = [];
  for (let page = 1; students.length < MAX_DELIVERY_ENROLLMENT_BATCH_SIZE; page += 1) {
    const { items, total } = await fetchEnrollableStudents({
      deliveryId,
      classSectionId,
      page,
      limit: MAX_PAGE_SIZE,
    });
    students.push(...items);
    if (items.length === 0 || students.length >= total) break;
  }
  return students;
}

/** GET /deliveries/:id/progress/students; active students only, the API default. */
export function fetchStudentProgressList({
  deliveryId,
  page,
  limit,
  q,
  sort,
}: StudentProgressListParams) {
  const search = buildListSearchParams(page, limit, { q, sort });
  return apiFetch<Paginated<StudentProgress>>(
    `${DELIVERY_ENDPOINTS.studentProgressList(deliveryId)}?${search.toString()}`,
  );
}

/** GET /deliveries/:id/progress/students/:studentId */
export function fetchStudentProgress(deliveryId: string, studentId: string) {
  return apiFetch<StudentProgressDetail>(DELIVERY_ENDPOINTS.studentProgress(deliveryId, studentId));
}

/** GET /deliveries/:id/grades, every page. The averages are the same on each of them. */
export async function fetchDeliveryGrades(
  deliveryId: string,
  classSectionId?: string,
): Promise<DeliveryGrades> {
  const fetchPage = (page: number) => {
    const search = buildListSearchParams(page, MAX_PAGE_SIZE, { classSectionId });
    return apiFetch<DeliveryGradesPage>(
      `${DELIVERY_ENDPOINTS.grades(deliveryId)}?${search.toString()}`,
    );
  };
  const first = await fetchPage(1);
  const students = await fetchAllPages((page) =>
    page === 1 ? Promise.resolve(first) : fetchPage(page),
  );
  return { students, assignments: first.assignments, classAverage: first.classAverage };
}

/** GET /deliveries/:id/releases; server-side delivery visibility is enforced. */
export function fetchDeliveryReleaseOutline(deliveryId: string) {
  return apiFetch<ReleaseOutlineResponse>(DELIVERY_ENDPOINTS.releases(deliveryId));
}

/** PUT /deliveries/:id/releases/lessons/:lessonId */
export function releaseDeliveryLesson(deliveryId: string, lessonId: string) {
  return apiFetch<LessonReleaseResponse>(DELIVERY_ENDPOINTS.releaseLesson(deliveryId, lessonId), {
    method: 'PUT',
  });
}

/** DELETE /deliveries/:id/releases/lessons/:lessonId */
export async function unreleaseDeliveryLesson(deliveryId: string, lessonId: string): Promise<void> {
  await apiFetch<undefined>(DELIVERY_ENDPOINTS.releaseLesson(deliveryId, lessonId), {
    method: 'DELETE',
  });
}

/** POST /deliveries/:id/releases/modules/:moduleId */
export function releaseDeliveryModule(deliveryId: string, moduleId: string) {
  return apiFetch<ModuleReleaseResponse>(DELIVERY_ENDPOINTS.releaseModule(deliveryId, moduleId), {
    method: 'POST',
  });
}

/** PUT or DELETE /deliveries/:id/teachings/lessons/:lessonId */
export async function setLessonTaught(
  deliveryId: string,
  lessonId: string,
  taught: boolean,
): Promise<void> {
  await apiFetch<unknown>(DELIVERY_ENDPOINTS.taughtLesson(deliveryId, lessonId), {
    method: taught ? 'PUT' : 'DELETE',
  });
}

/** GET /deliveries/:id/enrollments */
export function fetchDeliveryEnrollments({
  deliveryId,
  page,
  limit,
  q,
  status,
}: DeliveryEnrollmentListParams) {
  const search = buildListSearchParams(page, limit, { q, status });
  return apiFetch<Paginated<DeliveryEnrollment>>(
    `${DELIVERY_ENDPOINTS.enrollments(deliveryId)}?${search.toString()}`,
  );
}

/** POST /deliveries/:id/enrollments */
export function enrollDeliveryStudents(deliveryId: string, payload: EnrollDeliveryStudentsPayload) {
  return apiFetch<EnrollmentCounts>(DELIVERY_ENDPOINTS.enrollments(deliveryId), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** DELETE /deliveries/:id/enrollments/:studentId */
export async function removeDeliveryStudent(deliveryId: string, studentId: string): Promise<void> {
  await apiFetch<undefined>(DELIVERY_ENDPOINTS.enrollment(deliveryId, studentId), {
    method: 'DELETE',
  });
}
