/** Teacher dashboard reads, scoped to the teacher's active delivery assignments in their own school. */
import { Injectable } from '@nestjs/common';
import {
  AssignmentStatus,
  ContentStatus,
  LessonAudience,
  Prisma,
  SubmissionStatus,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  renewedWithoutGapSql,
  businessDateSql,
  courseAccessSql,
  subscriptionStatusSql,
  SubscriptionStatus,
} from '../../entitlement/subscription-term.js';
import {
  activeDeliverySql,
  activeEnrollmentSql,
  activeSchoolSql,
  activeUserSql,
} from '../../entitlement/status-rules.js';
import {
  releasedStudentLessonFilter,
  studentVisibleAssignmentSql,
} from '../../entitlement/learning-visibility.js';
import {
  ASSIGNMENT_LIST_LIMIT,
  DRAFTS_LIMIT,
  RELEASE_NUDGE_THRESHOLD,
  STUDENTS_ATTENTION_LIMIT,
  SUBSCRIPTION_NOTICE_DAYS,
  TO_GRADE_LIMIT,
} from '../dashboard.constants.js';
import type {
  TeacherAssignmentRow,
  TeacherDeliveryRow,
  TeacherDraftRow,
  TeacherStudentAttentionRow,
  TeacherToGradeAssignmentRow,
  TeacherToGradeRow,
} from '../dashboard.types.js';

@Injectable()
export class TeacherDashboardRepository {
  constructor(private readonly prisma: PrismaService) {}

  findTeacherDeliveries(
    teacherId: string,
    schoolId: string,
    today: string,
  ): Promise<TeacherDeliveryRow[]> {
    const progressLessonFilter = releasedStudentLessonFilter();
    return this.prisma.$queryRaw<TeacherDeliveryRow[]>(Prisma.sql`
      WITH ${teacherDeliveriesCte(teacherId, schoolId)},
      ${activeEnrollmentsCte()},
      enrollment_counts AS (
        SELECT delivery_id, COUNT(*) AS enrolled_students
        FROM active_enrollments
        GROUP BY delivery_id
      ),
      progress_per_student AS (
        SELECT
          e.delivery_id,
          e.student_id,
          COUNT(DISTINCT l.id)::numeric AS lessons_total,
          COUNT(DISTINCT completion.lesson_id)::numeric AS lessons_completed
        FROM active_enrollments e
        JOIN teacher_deliveries td ON td.delivery_id = e.delivery_id
        LEFT JOIN delivery_lesson_releases release
          ON release.delivery_id = e.delivery_id
         AND release.course_id = td.course_id
        LEFT JOIN lessons l
          ON l.id = release.lesson_id
         AND l.course_id = release.course_id
         AND ${progressLessonFilter}
        LEFT JOIN lesson_completions completion
          ON completion.delivery_id = e.delivery_id
         AND completion.student_id = e.student_id
         AND completion.lesson_id = l.id
        GROUP BY e.delivery_id, e.student_id
      ),
      progress_counts AS (
        SELECT
          delivery_id,
          ROUND(AVG(
            CASE
              WHEN lessons_total = 0 THEN 0::numeric
              ELSE lessons_completed * 100 / lessons_total
            END
          ))::int AS average_progress_percent
        FROM progress_per_student
        GROUP BY delivery_id
      ),
      total_lesson_counts AS (
        SELECT td.delivery_id, COUNT(l.id) AS total_lessons
        FROM teacher_deliveries td
        LEFT JOIN lessons l
          ON l.course_id = td.course_id
         AND ${releasableLessonSql()}
        GROUP BY td.delivery_id
      ),
      released_lesson_counts AS (
        SELECT
          td.delivery_id,
          COUNT(l.id) FILTER (WHERE ${releasableLessonSql()}) AS released_lessons,
          -- Includes archived lessons: students can still open the ones released to them.
          COUNT(l.id) AS visible_lessons
        FROM teacher_deliveries td
        LEFT JOIN delivery_lesson_releases release
          ON release.delivery_id = td.delivery_id
         AND release.course_id = td.course_id
        LEFT JOIN lessons l
          ON l.id = release.lesson_id
         AND l.course_id = release.course_id
         AND ${progressLessonFilter}
        GROUP BY td.delivery_id
      ),
      completed_released_lesson_counts AS (
        SELECT e.delivery_id, COUNT(completion.lesson_id) AS completed_released_lessons
        FROM active_enrollments e
        JOIN teacher_deliveries td ON td.delivery_id = e.delivery_id
        JOIN delivery_lesson_releases release
          ON release.delivery_id = e.delivery_id
         AND release.course_id = td.course_id
        JOIN lessons l
          ON l.id = release.lesson_id
         AND l.course_id = release.course_id
         AND ${progressLessonFilter}
        JOIN lesson_completions completion
          ON completion.delivery_id = e.delivery_id
         AND completion.student_id = e.student_id
         AND completion.lesson_id = l.id
        GROUP BY e.delivery_id
      ),
      ungraded_submission_counts AS (
        SELECT submission.delivery_id, COUNT(*) AS ungraded_submissions
        FROM submissions submission
        JOIN active_enrollments e
          ON e.delivery_id = submission.delivery_id
         AND e.student_id = submission.student_id
        WHERE submission.status = ${SubmissionStatus.SUBMITTED}::submission_status
        GROUP BY submission.delivery_id
      ),
      subscription_notice_dates AS (
        SELECT td.delivery_id, MAX(to_char(subscription.end_date, 'YYYY-MM-DD')) AS ends_on
        FROM teacher_deliveries td
        JOIN subscriptions subscription
          ON subscription.school_id = td.school_id
         AND subscription.course_id = td.course_id
        WHERE ${subscriptionStatusSql('subscription', SubscriptionStatus.ACTIVE, businessDateSql(today))}
          -- Reporting, not validity: only current terms ending inside the notice period.
          AND subscription.end_date <= ${today}::date + ${SUBSCRIPTION_NOTICE_DAYS}::int
          AND NOT ${renewedWithoutGapSql('subscription')}
        GROUP BY td.delivery_id
      )
      SELECT
        td.delivery_id::text AS "deliveryId",
        td.label AS "label",
        td.academic_year AS "academicYear",
        td.course_id::text AS "courseId",
        td.course_title AS "courseTitle",
        td.thumbnail_key AS "thumbnailKey",
        td.school_id::text AS "schoolId",
        td.school_name AS "schoolName",
        COALESCE(enrollment_counts.enrolled_students, 0)::bigint AS "enrolledStudents",
        COALESCE(progress_counts.average_progress_percent, 0)::int AS "averageProgressPercent",
        COALESCE(ungraded_submission_counts.ungraded_submissions, 0)::bigint AS "ungradedSubmissions",
        COALESCE(released_lesson_counts.released_lessons, 0)::bigint AS "releasedLessons",
        COALESCE(total_lesson_counts.total_lessons, 0)::bigint AS "totalLessons",
        CASE
          WHEN COALESCE(enrollment_counts.enrolled_students, 0) > 0
            AND COALESCE(released_lesson_counts.visible_lessons, 0) = 0
            THEN 'NOTHING_RELEASED'
          WHEN COALESCE(enrollment_counts.enrolled_students, 0) > 0
            AND COALESCE(released_lesson_counts.visible_lessons, 0) > 0
            AND released_lesson_counts.released_lessons < total_lesson_counts.total_lessons
            AND COALESCE(completed_released_lesson_counts.completed_released_lessons, 0)::numeric
              >= enrollment_counts.enrolled_students
                * released_lesson_counts.visible_lessons
                * ${RELEASE_NUDGE_THRESHOLD}::numeric
            THEN 'RUNNING_OUT'
          ELSE NULL
        END AS "releaseNudge",
        ${courseAccessSql('td', businessDateSql(today))} AS "subscriptionActive",
        subscription_notice_dates.ends_on AS "subscriptionEndsOn"
      FROM teacher_deliveries td
      LEFT JOIN enrollment_counts ON enrollment_counts.delivery_id = td.delivery_id
      LEFT JOIN progress_counts ON progress_counts.delivery_id = td.delivery_id
      LEFT JOIN ungraded_submission_counts
        ON ungraded_submission_counts.delivery_id = td.delivery_id
      LEFT JOIN released_lesson_counts ON released_lesson_counts.delivery_id = td.delivery_id
      LEFT JOIN total_lesson_counts ON total_lesson_counts.delivery_id = td.delivery_id
      LEFT JOIN completed_released_lesson_counts
        ON completed_released_lesson_counts.delivery_id = td.delivery_id
      LEFT JOIN subscription_notice_dates ON subscription_notice_dates.delivery_id = td.delivery_id
      ORDER BY td.course_title ASC, td.label ASC, td.delivery_id ASC
    `);
  }

  /** No visibility filter: a submission proves the student could open the work, and it must be graded even if the lesson is unreleased later. */
  getTeacherToGrade(
    teacherId: string,
    schoolId: string,
    today: string,
  ): Promise<TeacherToGradeRow[]> {
    return this.prisma.$queryRaw<TeacherToGradeRow[]>(Prisma.sql`
      WITH ${workableDeliveriesCte(teacherId, schoolId, today)},
      ${activeEnrollmentsCte()}
      SELECT
        count(*) OVER ()::bigint AS total,
        submission.id::text AS "submissionId",
        assignment.id::text AS "assignmentId",
        assignment.title AS "assignmentTitle",
        td.delivery_id::text AS "deliveryId",
        td.label AS "deliveryLabel",
        td.course_title AS "courseTitle",
        student.id::text AS "studentId",
        student.name AS "studentName",
        submission.submitted_at AS "submittedAt",
        submission.due_at_at_submission AS "dueAtAtSubmission"
      FROM submissions submission
      JOIN active_enrollments enrollment
        ON enrollment.delivery_id = submission.delivery_id
       AND enrollment.student_id = submission.student_id
      JOIN teacher_deliveries td ON td.delivery_id = submission.delivery_id
      JOIN assignments assignment
        ON assignment.id = submission.assignment_id
       AND assignment.delivery_id = submission.delivery_id
      JOIN users student ON student.id = submission.student_id
      WHERE submission.status = ${SubmissionStatus.SUBMITTED}::submission_status
      ORDER BY submission.submitted_at ASC, submission.id ASC
      LIMIT ${TO_GRADE_LIMIT}
    `);
  }

  /** The same work as getTeacherToGrade, one row per assignment. */
  getTeacherToGradeAssignments(
    teacherId: string,
    schoolId: string,
    today: string,
  ): Promise<TeacherToGradeAssignmentRow[]> {
    return this.prisma.$queryRaw<TeacherToGradeAssignmentRow[]>(Prisma.sql`
      WITH ${workableDeliveriesCte(teacherId, schoolId, today)},
      ${activeEnrollmentsCte()}
      SELECT
        assignment.id::text AS "assignmentId",
        assignment.title AS "assignmentTitle",
        td.delivery_id::text AS "deliveryId",
        td.label AS "deliveryLabel",
        td.course_title AS "courseTitle",
        count(*)::bigint AS "waitingCount",
        MIN(submission.submitted_at) AS "oldestSubmittedAt"
      FROM submissions submission
      JOIN active_enrollments enrollment
        ON enrollment.delivery_id = submission.delivery_id
       AND enrollment.student_id = submission.student_id
      JOIN teacher_deliveries td ON td.delivery_id = submission.delivery_id
      JOIN assignments assignment
        ON assignment.id = submission.assignment_id
       AND assignment.delivery_id = submission.delivery_id
      WHERE submission.status = ${SubmissionStatus.SUBMITTED}::submission_status
      GROUP BY assignment.id, assignment.title, td.delivery_id, td.label, td.course_title
      ORDER BY MIN(submission.submitted_at) ASC, assignment.id ASC
      LIMIT ${TO_GRADE_LIMIT}
    `);
  }

  getTeacherDueSoon(
    teacherId: string,
    schoolId: string,
    today: string,
    now: Date,
    dueSoonEnd: Date,
  ): Promise<TeacherAssignmentRow[]> {
    return this.prisma.$queryRaw<TeacherAssignmentRow[]>(Prisma.sql`
      WITH ${workableDeliveriesCte(teacherId, schoolId, today)},
      ${teacherAssignmentCandidatesCte(Prisma.sql`
        assignment.due_at > ${now}::timestamptz
        AND assignment.due_at <= ${dueSoonEnd}::timestamptz
      `)},
      ${teacherAssignmentCountCtes()}
      SELECT
        count(*) OVER ()::bigint AS total,
        assignment.id::text AS "assignmentId",
        assignment.title AS title,
        assignment.delivery_id::text AS "deliveryId",
        assignment.delivery_label AS "deliveryLabel",
        assignment.course_title AS "courseTitle",
        assignment.due_at AS "dueAt",
        COALESCE(submitted_counts.submitted_count, 0)::bigint AS "submittedCount",
        COALESCE(enrollment_counts.enrolled_count, 0)::bigint AS "enrolledCount"
      FROM candidate_assignments assignment
      LEFT JOIN enrollment_counts ON enrollment_counts.delivery_id = assignment.delivery_id
      LEFT JOIN submitted_counts ON submitted_counts.assignment_id = assignment.id
      ORDER BY assignment.due_at ASC, assignment.id ASC
      LIMIT ${ASSIGNMENT_LIST_LIMIT}
    `);
  }

  getTeacherOverdue(
    teacherId: string,
    schoolId: string,
    today: string,
    now: Date,
    overdueStart: Date,
  ): Promise<TeacherAssignmentRow[]> {
    return this.prisma.$queryRaw<TeacherAssignmentRow[]>(Prisma.sql`
      WITH ${workableDeliveriesCte(teacherId, schoolId, today)},
      ${teacherAssignmentCandidatesCte(Prisma.sql`
        assignment.due_at <= ${now}::timestamptz
        AND assignment.due_at >= ${overdueStart}::timestamptz
      `)},
      ${teacherAssignmentCountCtes()}
      SELECT
        count(*) OVER ()::bigint AS total,
        assignment.id::text AS "assignmentId",
        assignment.title AS title,
        assignment.delivery_id::text AS "deliveryId",
        assignment.delivery_label AS "deliveryLabel",
        assignment.course_title AS "courseTitle",
        assignment.due_at AS "dueAt",
        COALESCE(submitted_counts.submitted_count, 0)::bigint AS "submittedCount",
        COALESCE(enrollment_counts.enrolled_count, 0)::bigint AS "enrolledCount"
      FROM candidate_assignments assignment
      LEFT JOIN enrollment_counts ON enrollment_counts.delivery_id = assignment.delivery_id
      LEFT JOIN submitted_counts ON submitted_counts.assignment_id = assignment.id
      WHERE COALESCE(submitted_counts.submitted_count, 0)
        < COALESCE(enrollment_counts.enrolled_count, 0)
      ORDER BY assignment.due_at DESC, assignment.id ASC
      LIMIT ${ASSIGNMENT_LIST_LIMIT}
    `);
  }

  getTeacherDrafts(teacherId: string, schoolId: string, today: string): Promise<TeacherDraftRow[]> {
    return this.prisma.$queryRaw<TeacherDraftRow[]>(Prisma.sql`
      WITH ${workableDeliveriesCte(teacherId, schoolId, today)}
      SELECT
        count(*) OVER ()::bigint AS total,
        assignment.id::text AS "assignmentId",
        assignment.title AS title,
        td.delivery_id::text AS "deliveryId",
        td.label AS "deliveryLabel",
        td.course_title AS "courseTitle",
        assignment.created_at AS "createdAt"
      FROM assignments assignment
      JOIN teacher_deliveries td ON td.delivery_id = assignment.delivery_id
      WHERE assignment.status = ${AssignmentStatus.DRAFT}::assignment_status
      ORDER BY assignment.created_at DESC, assignment.id ASC
      LIMIT ${DRAFTS_LIMIT}
    `);
  }

  getTeacherStudentsAttention(
    teacherId: string,
    schoolId: string,
    today: string,
    now: Date,
    inactivityCutoff: Date,
  ): Promise<TeacherStudentAttentionRow[]> {
    const lessonFilter = releasedStudentLessonFilter();
    return this.prisma.$queryRaw<TeacherStudentAttentionRow[]>(Prisma.sql`
      WITH ${workableDeliveriesCte(teacherId, schoolId, today)},
      ${activeEnrollmentsCte()},
      released_lessons AS (
        SELECT td.delivery_id, l.id AS lesson_id
        FROM teacher_deliveries td
        JOIN delivery_lesson_releases release
          ON release.delivery_id = td.delivery_id
         AND release.course_id = td.course_id
        JOIN lessons l
          ON l.id = release.lesson_id
         AND l.course_id = release.course_id
         AND ${lessonFilter}
      ),
      -- Local EXPLAIN showed avoiding a per-enrollment recount of released lessons.
      released_lesson_counts AS MATERIALIZED (
        SELECT delivery_id, COUNT(*) AS released_count
        FROM released_lessons
        GROUP BY delivery_id
      ),
      completion_counts AS (
        SELECT
          e.enrollment_id,
          e.delivery_id,
          e.student_id,
          e.enrolled_at,
          COUNT(DISTINCT completion.lesson_id) AS completed_count
        FROM active_enrollments e
        LEFT JOIN released_lessons released ON released.delivery_id = e.delivery_id
        LEFT JOIN lesson_completions completion
          ON completion.delivery_id = e.delivery_id
         AND completion.student_id = e.student_id
         AND completion.lesson_id = released.lesson_id
        GROUP BY e.enrollment_id, e.delivery_id, e.student_id, e.enrolled_at
      ),
      last_completions AS (
        SELECT e.enrollment_id, MAX(completion.completed_at) AS last_completion_at
        FROM active_enrollments e
        LEFT JOIN lesson_completions completion
          ON completion.delivery_id = e.delivery_id
         AND completion.student_id = e.student_id
        GROUP BY e.enrollment_id
      ),
      overdue_counts AS (
        SELECT e.enrollment_id, COUNT(assignment.id) AS overdue_count
        FROM active_enrollments e
        JOIN assignments assignment
          ON assignment.delivery_id = e.delivery_id
         AND ${studentVisibleAssignmentSql('assignment')}
         AND assignment.due_at < ${now}::timestamptz
         AND assignment.due_at > e.enrolled_at
        WHERE NOT EXISTS (
          SELECT 1
          FROM submissions submission
          WHERE submission.assignment_id = assignment.id
            AND submission.student_id = e.student_id
            AND submission.delivery_id = e.delivery_id
        )
        GROUP BY e.enrollment_id
      ),
      -- Local EXPLAIN showed this avoids repeated nested-loop scans of the aggregates.
      enrollment_metrics AS MATERIALIZED (
        SELECT
          completion.enrollment_id,
          completion.delivery_id,
          completion.student_id,
          completion.enrolled_at,
          completion.completed_count,
          last_completion.last_completion_at,
          COALESCE(overdue_count.overdue_count, 0) AS overdue_count
        FROM completion_counts completion
        LEFT JOIN last_completions last_completion
          ON last_completion.enrollment_id = completion.enrollment_id
        LEFT JOIN overdue_counts overdue_count
          ON overdue_count.enrollment_id = completion.enrollment_id
      ),
      enrollment_activity AS (
        SELECT
          metrics.enrollment_id,
          metrics.student_id,
          metrics.delivery_id,
          GREATEST(metrics.enrolled_at, COALESCE(metrics.last_completion_at, metrics.enrolled_at))
            AS last_activity_at,
          COALESCE(released_count.released_count, 0) > metrics.completed_count AS has_lessons_left,
          metrics.overdue_count
        FROM enrollment_metrics metrics
        LEFT JOIN released_lesson_counts released_count
          ON released_count.delivery_id = metrics.delivery_id
      ),
      enrollment_flags AS (
        SELECT
          activity.*,
          activity.has_lessons_left
            AND activity.last_activity_at < ${inactivityCutoff}::timestamptz AS is_inactive
        FROM enrollment_activity activity
      ),
      candidates AS (
        SELECT
          flags.student_id,
          student.name AS student_name,
          td.delivery_id,
          td.label AS delivery_label,
          td.course_title,
          CASE
            WHEN flags.overdue_count >= 1 THEN 'OVERDUE_NOT_SUBMITTED'
            ELSE 'INACTIVE'
          END AS reason,
          flags.last_activity_at,
          flags.is_inactive,
          flags.overdue_count
        FROM enrollment_flags flags
        -- Unlike the counts, this list skips inactive accounts: they can't sign in to catch up.
        JOIN users student
          ON student.id = flags.student_id
         AND ${activeUserSql('student')}
        JOIN teacher_deliveries td ON td.delivery_id = flags.delivery_id
        WHERE flags.overdue_count >= 1 OR flags.is_inactive
      )
      SELECT
        COUNT(*) OVER ()::bigint AS total,
        candidate.student_id::text AS "studentId",
        candidate.student_name AS "studentName",
        candidate.delivery_id::text AS "deliveryId",
        candidate.delivery_label AS "deliveryLabel",
        candidate.course_title AS "courseTitle",
        candidate.reason AS reason,
        CASE WHEN candidate.is_inactive THEN candidate.last_activity_at ELSE NULL END
          AS "lastActivityAt",
        CASE WHEN candidate.reason = 'OVERDUE_NOT_SUBMITTED' THEN candidate.overdue_count ELSE NULL END
          AS "overdueCount"
      FROM candidates candidate
      ORDER BY
        CASE WHEN candidate.reason = 'OVERDUE_NOT_SUBMITTED' THEN 0 ELSE 1 END,
        candidate.overdue_count DESC,
        candidate.last_activity_at ASC,
        candidate.student_name ASC,
        candidate.student_id ASC,
        candidate.delivery_id ASC
      LIMIT ${STUDENTS_ATTENTION_LIMIT}
    `);
  }
}

/** Lesson `l` can be released now. SQL twin of getLessonReleaseIneligibilityReason; change both together. */
function releasableLessonSql(): Prisma.Sql {
  return Prisma.sql`
    l.status = ${ContentStatus.ACTIVE}::content_status
    AND l.audience = ${LessonAudience.STUDENT}::lesson_audience
    AND EXISTS (
      SELECT 1
      FROM modules active_module
      WHERE active_module.id = l.module_id
        AND active_module.status = ${ContentStatus.ACTIVE}::content_status
    )
  `;
}

/** Deliveries with course access today. Without it, grading, publishing and editing are refused. */
function workableDeliveriesCte(teacherId: string, schoolId: string, today: string): Prisma.Sql {
  return teacherDeliveriesCte(
    teacherId,
    schoolId,
    Prisma.sql`AND ${courseAccessSql('d', businessDateSql(today))}`,
  );
}

function teacherDeliveriesCte(
  teacherId: string,
  schoolId: string,
  extraFilter: Prisma.Sql = Prisma.empty,
): Prisma.Sql {
  return Prisma.sql`
    teacher_deliveries AS (
      SELECT
        d.id AS delivery_id,
        d.label,
        d.academic_year,
        d.course_id,
        course.title AS course_title,
        course.thumbnail_key,
        school.id AS school_id,
        school.name AS school_name
      FROM deliveries d
      JOIN delivery_teachers dt
        ON dt.delivery_id = d.id
       AND dt.school_id = d.school_id
       AND dt.teacher_id = ${teacherId}::uuid
       -- Active delivery assignment; canonical rule: access/delivery-visibility.ts
       AND dt.removed_at IS NULL
      JOIN schools school
        ON school.id = d.school_id
       AND ${activeSchoolSql('school')}
      JOIN courses course ON course.id = d.course_id
      WHERE d.school_id = ${schoolId}::uuid
        AND ${activeDeliverySql('d')}
        ${extraFilter}
    )
  `;
}

/**
 * Active enrollments in the teacher's deliveries, whatever the account status, so counts match the
 * grading, assignment and progress pages; needs teacher_deliveries.
 */
function activeEnrollmentsCte(): Prisma.Sql {
  return Prisma.sql`
    active_enrollments AS (
      SELECT e.id AS enrollment_id, e.delivery_id, e.student_id, e.enrolled_at
      FROM delivery_enrollments e
      JOIN teacher_deliveries td ON td.delivery_id = e.delivery_id
      WHERE ${activeEnrollmentSql('e')}
    )
  `;
}

/** Deadlines students can act on: an assignment on an unreleased lesson is not due for anyone yet. */
function teacherAssignmentCandidatesCte(predicate: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`
    candidate_assignments AS (
      SELECT
        assignment.id,
        assignment.delivery_id,
        assignment.title,
        assignment.due_at,
        td.label AS delivery_label,
        td.course_title
      FROM assignments assignment
      JOIN teacher_deliveries td ON td.delivery_id = assignment.delivery_id
      WHERE ${studentVisibleAssignmentSql('assignment')}
        AND ${predicate}
    )
  `;
}

function teacherAssignmentCountCtes(): Prisma.Sql {
  return Prisma.sql`
    ${activeEnrollmentsCte()},
    enrollment_counts AS (
      SELECT delivery_id, count(*) AS enrolled_count
      FROM active_enrollments
      GROUP BY delivery_id
    ),
    submitted_counts AS (
      SELECT submission.assignment_id, count(*) AS submitted_count
      FROM candidate_assignments candidate
      JOIN submissions submission
        ON submission.assignment_id = candidate.id
       AND submission.delivery_id = candidate.delivery_id
      JOIN active_enrollments enrollment
        ON enrollment.delivery_id = submission.delivery_id
       AND enrollment.student_id = submission.student_id
      GROUP BY submission.assignment_id
    )
  `;
}
