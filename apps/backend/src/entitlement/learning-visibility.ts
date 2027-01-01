/** Actor-free rules for released student lessons, student-visible assignments and grades; used by learning, progress and dashboard. */
import { AssignmentStatus, Prisma, SubmissionStatus } from '../generated/prisma/client.js';
import { servableContentSql } from './status-rules.js';
import { sqlAlias } from './subscription-term.js';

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

/**
 * The assignments row at `alias` is visible to students of its own delivery: PUBLISHED, and its anchor is
 * open to them there. Delivery scoping is the caller's job.
 * @throws Error when the alias is not a plain lower-case identifier.
 */
export function studentVisibleAssignmentSql(alias: string) {
  const a = sqlAlias(alias);
  return Prisma.sql`
    ${a}.status = ${AssignmentStatus.PUBLISHED}::assignment_status
    AND ${assignmentAnchorReleasedSql(alias)}
  `;
}

/**
 * The anchor of the assignments row at `alias` is open to students of its delivery, whatever the
 * assignment's status. A lesson anchor must be a released student lesson; a module anchor must hold at
 * least one. Unanchored work is always open.
 * @throws Error when the alias is not a plain lower-case identifier.
 */
export function assignmentAnchorReleasedSql(alias: string) {
  const a = sqlAlias(alias);
  return Prisma.sql`(
    (${a}.lesson_id IS NULL AND ${a}.module_id IS NULL)
    OR EXISTS (
      SELECT 1
      FROM delivery_lesson_releases r
      JOIN lessons l
        ON l.id = r.lesson_id
       AND l.course_id = r.course_id
      WHERE r.delivery_id = ${a}.delivery_id
        AND r.lesson_id = ${a}.lesson_id
        AND r.course_id = ${a}.course_id
        AND ${releasedStudentLessonFilter()}
    )
    OR EXISTS (
      SELECT 1
      FROM delivery_lesson_releases r
      JOIN lessons l
        ON l.id = r.lesson_id
       AND l.course_id = r.course_id
      WHERE r.delivery_id = ${a}.delivery_id
        AND l.module_id = ${a}.module_id
        AND r.course_id = ${a}.course_id
        AND ${releasedStudentLessonFilter()}
    )
  )`;
}

/** Returns the shared SQL predicate for student-visible assignments of one delivery. */
export function studentAssignmentVisibilityWhere(deliveryId: string, assignmentId?: string) {
  return Prisma.sql`
    a.delivery_id = ${deliveryId}::uuid
    AND ${studentVisibleAssignmentSql('a')}
    ${assignmentId === undefined ? Prisma.empty : Prisma.sql`AND a.id = ${assignmentId}::uuid`}
  `;
}

/**
 * Staff reports count an assignment for a student when the student can see it, or has a grade for it:
 * unreleasing or unpublishing must not take earned grades out of averages. JS twin:
 * `countsForStudent` below; change both together.
 */
export function countedAssignmentSql(alias: string, studentId: Prisma.Sql) {
  const a = sqlAlias(alias);
  return Prisma.sql`(
    (${studentVisibleAssignmentSql(alias)})
    OR EXISTS (
      SELECT 1
      FROM submissions graded_submission
      WHERE graded_submission.assignment_id = ${a}.id
        AND graded_submission.student_id = ${studentId}
        AND graded_submission.status = ${SubmissionStatus.GRADED}::submission_status
    )
  )`;
}

/** JS twin of `countedAssignmentSql` above. */
export function countsForStudent(
  assignment: { visible: boolean },
  submission: { status: SubmissionStatus } | undefined,
): boolean {
  return assignment.visible || submission?.status === SubmissionStatus.GRADED;
}

/**
 * Multiple-choice results (score and right/wrong marks) open after the due date. Earlier, a student
 * could share confirmed answers with the class, or find them by resubmitting.
 */
export function mcqResultsOpen(dueAt: Date | null, now: Date): boolean {
  return dueAt !== null && now > dueAt;
}

/**
 * Shows a grade to its student. An auto-graded (MCQ) score follows `mcqResultsOpen`; teacher grades
 * always show. SQL twin: `studentGradeVisibleSql` below; change both together.
 */
export function showStudentGrade(
  assignment: { dueAt: Date | null },
  submission: { gradedById: string | null },
  now: Date,
): boolean {
  return submission.gradedById !== null || mcqResultsOpen(assignment.dueAt, now);
}

/**
 * SQL twin of `showStudentGrade` above: a teacher grade always shows; an
 * auto-graded score shows once the due date has passed. `now` comes from the
 * app so SQL and mapper reads agree.
 */
export function studentGradeVisibleSql(
  assignmentAlias: string,
  submissionAlias: string,
  now: Date,
) {
  const a = sqlAlias(assignmentAlias);
  const s = sqlAlias(submissionAlias);
  return Prisma.sql`(
    ${s}.graded_by_id IS NOT NULL
    OR (${a}.due_at IS NOT NULL AND ${now}::timestamptz > ${a}.due_at)
  )`;
}
