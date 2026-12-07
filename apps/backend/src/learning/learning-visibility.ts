import { Prisma } from '../generated/prisma/client.js';

/** Returns the shared SQL filter for student progress and lesson visibility. */
export function releasedStudentLessonFilter() {
  return Prisma.sql`
    l.status IN ('ACTIVE'::content_status, 'ARCHIVED'::content_status)
    AND l.audience = 'STUDENT'::lesson_audience
  `;
}
