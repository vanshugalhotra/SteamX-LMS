import { AssignmentStatus, Prisma } from '../generated/prisma/client.js';

/** Returns the shared SQL filter for student progress and lesson visibility. */
export function releasedStudentLessonFilter() {
  return Prisma.sql`
    l.status IN ('ACTIVE'::content_status, 'ARCHIVED'::content_status)
    AND l.audience = 'STUDENT'::lesson_audience
  `;
}

/** Returns the shared SQL predicate for student-visible assignments. */
export function studentAssignmentVisibilityWhere(deliveryId: string, assignmentId?: string) {
  const lessonFilter = releasedStudentLessonFilter();
  return Prisma.sql`
    a.delivery_id = ${deliveryId}::uuid
    AND a.status = ${AssignmentStatus.PUBLISHED}::assignment_status
    AND (
      a.lesson_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM delivery_lesson_releases r
        JOIN lessons l
          ON l.id = r.lesson_id
         AND l.course_id = r.course_id
        WHERE r.delivery_id = a.delivery_id
          AND r.lesson_id = a.lesson_id
          AND r.course_id = a.course_id
          AND ${lessonFilter}
      )
    )
    ${assignmentId === undefined ? Prisma.empty : Prisma.sql`AND a.id = ${assignmentId}::uuid`}
  `;
}
