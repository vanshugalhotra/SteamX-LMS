/** Actor-free SQL rules for released student lessons and student-visible assignments; used by learning, progress and dashboard. */
import { AssignmentStatus, Prisma } from '../generated/prisma/client.js';
import { servableContentSql } from './status-rules.js';

/** Returns the shared SQL filter for released student-visible lessons and progress. */
export function releasedStudentLessonFilter() {
  return Prisma.sql`
    ${servableContentSql('l')}
    AND l.audience = 'STUDENT'::lesson_audience
    AND EXISTS (
      SELECT 1
      FROM modules visible_module
      JOIN courses visible_course ON visible_course.id = visible_module.course_id
      WHERE visible_module.id = l.module_id
        AND visible_module.course_id = l.course_id
        AND ${servableContentSql('visible_module')}
        AND ${servableContentSql('visible_course')}
    )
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
