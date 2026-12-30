/** Student dashboard reads over the student's own active enrollments; content needs current course access. */
import { Injectable } from '@nestjs/common';
import { Prisma, SubmissionStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { courseAccessSql } from '../../entitlement/subscription-term.js';
import {
  activeDeliverySql,
  activeEnrollmentSql,
  activeSchoolSql,
  servableContentSql,
} from '../../entitlement/status-rules.js';
import {
  releasedStudentLessonFilter,
  studentGradeVisibleSql,
  studentVisibleAssignmentSql,
} from '../../entitlement/learning-visibility.js';
import { RECENT_GRADES_LIMIT, STUDENT_ASSIGNMENTS_LIMIT } from '../dashboard.constants.js';
import type {
  StudentAssignmentRow,
  StudentCourseRow,
  StudentRecentGradeRow,
} from '../dashboard.types.js';

@Injectable()
export class StudentDashboardRepository {
  constructor(private readonly prisma: PrismaService) {}

  findStudentCourses(studentId: string, schoolId: string): Promise<StudentCourseRow[]> {
    const lessonFilter = releasedStudentLessonFilter();
    return this.prisma.$queryRaw<StudentCourseRow[]>(Prisma.sql`
      WITH ${studentDeliveriesCte(studentId, schoolId)},
      released_lessons AS (
        SELECT
          release.delivery_id,
          l.id AS lesson_id,
          l.title AS lesson_title,
          l.position AS lesson_position,
          m.id AS module_id,
          m.title AS module_title,
          m.position AS module_position
        FROM student_deliveries delivery
        JOIN delivery_lesson_releases release
          ON release.delivery_id = delivery.delivery_id
         AND release.course_id = delivery.course_id
        JOIN lessons l
          ON l.id = release.lesson_id
         AND l.course_id = release.course_id
         AND ${lessonFilter}
        JOIN modules m
          ON m.id = l.module_id
         AND m.course_id = l.course_id
        JOIN courses c ON c.id = l.course_id
      ),
      released_counts AS (
        SELECT delivery_id, COUNT(*)::bigint AS released_lessons
        FROM released_lessons
        GROUP BY delivery_id
      ),
      completed_counts AS (
        SELECT
          released.delivery_id,
          COUNT(*)::bigint AS completed_lessons,
          MAX(completion.completed_at) AS last_completed_at
        FROM released_lessons released
        JOIN lesson_completions completion
          ON completion.delivery_id = released.delivery_id
         AND completion.student_id = ${studentId}::uuid
         AND completion.lesson_id = released.lesson_id
        GROUP BY released.delivery_id
      ),
      next_lessons AS (
        SELECT
          released.delivery_id,
          released.lesson_id,
          released.module_id,
          released.lesson_title,
          released.module_title,
          ROW_NUMBER() OVER (
            PARTITION BY released.delivery_id
            ORDER BY released.module_position, released.module_id,
                     released.lesson_position, released.lesson_id
          ) AS position
        FROM released_lessons released
        LEFT JOIN lesson_completions completion
          ON completion.delivery_id = released.delivery_id
         AND completion.student_id = ${studentId}::uuid
         AND completion.lesson_id = released.lesson_id
        WHERE completion.lesson_id IS NULL
      ),
      open_assignments AS (
        SELECT
          assignment.delivery_id,
          COUNT(*)::bigint AS assignments_to_do,
          MIN(assignment.due_at) AS next_due_at
        FROM assignments assignment
        JOIN student_deliveries delivery
          ON delivery.delivery_id = assignment.delivery_id
         AND delivery.has_access IS TRUE
        WHERE ${openAssignmentSql(studentId)}
        GROUP BY assignment.delivery_id
      )
      SELECT
        delivery.delivery_id::text AS "deliveryId",
        delivery.delivery_label AS "deliveryLabel",
        delivery.course_id::text AS "courseId",
        delivery.course_title AS "courseTitle",
        delivery.thumbnail_key AS "thumbnailKey",
        delivery.has_access AS "hasAccess",
        COALESCE(completed_counts.completed_lessons, 0)::bigint AS "completedLessons",
        COALESCE(released_counts.released_lessons, 0)::bigint AS "releasedLessons",
        next_lesson.lesson_id::text AS "nextLessonId",
        next_lesson.module_id::text AS "nextModuleId",
        next_lesson.lesson_title AS "nextLessonTitle",
        next_lesson.module_title AS "nextModuleTitle",
        COALESCE(open_assignments.assignments_to_do, 0)::bigint AS "assignmentsToDo",
        open_assignments.next_due_at AS "nextDueAt"
      FROM student_deliveries delivery
      LEFT JOIN released_counts ON released_counts.delivery_id = delivery.delivery_id
      LEFT JOIN completed_counts ON completed_counts.delivery_id = delivery.delivery_id
      LEFT JOIN next_lessons next_lesson
        ON next_lesson.delivery_id = delivery.delivery_id
       AND next_lesson.position = 1
      LEFT JOIN open_assignments ON open_assignments.delivery_id = delivery.delivery_id
      -- Last used course first: the dashboard's "Continue" opens the first course in progress.
      ORDER BY
        completed_counts.last_completed_at DESC NULLS LAST,
        delivery.course_title ASC,
        delivery.delivery_label ASC,
        delivery.delivery_id ASC
    `);
  }

  findStudentAssignments(
    studentId: string,
    schoolId: string,
    now: Date,
    dueSoonEnd: Date,
  ): Promise<StudentAssignmentRow[]> {
    const lessonFilter = releasedStudentLessonFilter();
    return this.prisma.$queryRaw<StudentAssignmentRow[]>(Prisma.sql`
      WITH ${studentDeliveriesCte(studentId, schoolId)},
      released_student_lessons AS (
        SELECT
          release.delivery_id,
          release.course_id,
          l.id AS lesson_id,
          l.module_id
        FROM student_deliveries delivery
        JOIN delivery_lesson_releases release
          ON release.delivery_id = delivery.delivery_id
         AND release.course_id = delivery.course_id
        JOIN lessons l
          ON l.id = release.lesson_id
         AND l.course_id = release.course_id
        WHERE ${lessonFilter}
      ),
      released_student_modules AS (
        SELECT delivery_id, course_id, module_id
        FROM released_student_lessons
        GROUP BY delivery_id, course_id, module_id
      ),
      assignment_candidates AS (
        SELECT
          assignment.id,
          assignment.title,
          delivery.delivery_id,
          delivery.delivery_label,
          delivery.course_title,
          assignment.due_at,
          CASE
            WHEN assignment.due_at <= ${now}::timestamptz THEN 'OVERDUE'
            WHEN assignment.due_at <= ${dueSoonEnd}::timestamptz THEN 'DUE_SOON'
            ELSE 'PENDING'
          END AS status,
          COALESCE(released_lesson.module_id, released_module.module_id) AS module_id,
          released_lesson.lesson_id
        FROM assignments assignment
        JOIN student_deliveries delivery
          ON delivery.delivery_id = assignment.delivery_id
         AND delivery.has_access IS TRUE
        LEFT JOIN released_student_lessons released_lesson
          ON released_lesson.delivery_id = delivery.delivery_id
         AND released_lesson.course_id = assignment.course_id
         AND released_lesson.lesson_id = assignment.lesson_id
        LEFT JOIN released_student_modules released_module
          ON released_module.delivery_id = delivery.delivery_id
         AND released_module.course_id = assignment.course_id
         AND released_module.module_id = assignment.module_id
        WHERE ${openAssignmentSql(studentId)}
      )
      SELECT
        COUNT(*) OVER ()::bigint AS total,
        id::text AS "assignmentId",
        title,
        delivery_id::text AS "deliveryId",
        delivery_label AS "deliveryLabel",
        course_title AS "courseTitle",
        due_at AS "dueAt",
        status,
        module_id::text AS "moduleId",
        lesson_id::text AS "lessonId"
      FROM assignment_candidates
      ORDER BY
        (status = 'OVERDUE') DESC,
        (status = 'DUE_SOON') DESC,
        due_at ASC,
        id ASC
      LIMIT ${STUDENT_ASSIGNMENTS_LIMIT}
    `);
  }

  findStudentRecentGrades(
    studentId: string,
    schoolId: string,
    now: Date,
  ): Promise<StudentRecentGradeRow[]> {
    return this.prisma.$queryRaw<StudentRecentGradeRow[]>(Prisma.sql`
      WITH ${studentDeliveriesCte(studentId, schoolId)}
      SELECT
        submission.id::text AS "submissionId",
        assignment.id::text AS "assignmentId",
        assignment.title AS "assignmentTitle",
        delivery.delivery_id::text AS "deliveryId",
        delivery.course_title AS "courseTitle",
        submission.grade_percent::float8 AS "gradePercent",
        submission.overall_feedback AS "overallFeedback",
        submission.graded_at AS "gradedAt",
        submission.graded_by_id IS NULL AS "isAutoGraded"
      FROM submissions submission
      JOIN student_deliveries delivery
        ON delivery.delivery_id = submission.delivery_id
       AND delivery.has_access IS TRUE
      JOIN assignments assignment
        ON assignment.id = submission.assignment_id
       AND assignment.delivery_id = submission.delivery_id
      WHERE submission.student_id = ${studentId}::uuid
        AND submission.status = ${SubmissionStatus.GRADED}::submission_status
        AND ${studentVisibleAssignmentSql('assignment')}
        AND ${studentGradeVisibleSql('assignment', 'submission', now)}
      ORDER BY submission.graded_at DESC, submission.id ASC
      LIMIT ${RECENT_GRADES_LIMIT}
    `);
  }
}

/** The `assignment` row is visible to students and this student has not submitted it yet. */
function openAssignmentSql(studentId: string): Prisma.Sql {
  return Prisma.sql`
    ${studentVisibleAssignmentSql('assignment')}
    AND NOT EXISTS (
      SELECT 1
      FROM submissions submission
      WHERE submission.assignment_id = assignment.id
        AND submission.delivery_id = assignment.delivery_id
        AND submission.student_id = ${studentId}::uuid
    )
  `;
}

function studentDeliveriesCte(studentId: string, schoolId: string): Prisma.Sql {
  return Prisma.sql`
    student_deliveries AS (
      SELECT
        d.id AS delivery_id,
        d.school_id,
        d.course_id,
        d.label AS delivery_label,
        course.title AS course_title,
        course.thumbnail_key,
        ${courseAccessSql('d')} AS has_access
      FROM delivery_enrollments enrollment
      JOIN deliveries d
        ON d.id = enrollment.delivery_id
       AND d.school_id = enrollment.school_id
       AND ${activeDeliverySql('d')}
      JOIN schools school
        ON school.id = d.school_id
       AND ${activeSchoolSql('school')}
      JOIN courses course
        ON course.id = d.course_id
       AND ${servableContentSql('course')}
      WHERE enrollment.student_id = ${studentId}::uuid
        AND enrollment.school_id = ${schoolId}::uuid
        -- Active student enrollment; canonical rule: access/delivery-visibility.ts
        AND ${activeEnrollmentSql('enrollment')}
    )
  `;
}
