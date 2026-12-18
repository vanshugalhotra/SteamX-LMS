import { Injectable } from '@nestjs/common';
import {
  AssetFileStatus,
  AssignmentStatus,
  Prisma,
  SchoolStatus,
  SubmissionStatus,
  UserStatus,
  UserType,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  courseAccessSql,
  subscriptionStatusSql,
  subscriptionStatusWhere,
  SubscriptionStatus,
} from '../entitlement/subscription-term.js';
import {
  activeDeliverySql,
  activeEnrollmentSql,
  activeSchoolSql,
  activeUserSql,
  servableContentSql,
} from '../entitlement/status-rules.js';
import {
  ASSIGNMENT_LIST_LIMIT,
  ATTENTION_LIST_LIMIT,
  DRAFTS_LIMIT,
  TO_GRADE_LIMIT,
  RECENT_GRADES_LIMIT,
  STUDENT_ASSIGNMENTS_LIMIT,
  EXPIRING_WINDOW_DAYS,
  RELEASE_NUDGE_THRESHOLD,
  RECENTLY_EXPIRED_WINDOW_DAYS,
  SETUP_GRACE_DAYS,
  SUBSCRIPTION_NOTICE_DAYS,
  STUDENTS_ATTENTION_LIMIT,
} from './dashboard.constants.js';
import {
  releasedStudentLessonFilter,
  studentGradeVisibleSql,
} from '../entitlement/learning-visibility.js';
import type {
  AdminSummary,
  AttentionList,
  DeliveryCapReachedRow,
  ExpiringSubscriptionRow,
  ProblemAssetRow,
  RecentlyExpiredSubscriptionRow,
  SetupIncompleteRow,
  StudentAssignmentRow,
  StudentCourseRow,
  StudentRecentGradeRow,
  TeacherAssignmentRow,
  TeacherDeliveryRow,
  TeacherDraftRow,
  TeacherStudentAttentionRow,
  TeacherToGradeRow,
} from './dashboard.types.js';

@Injectable()
export class DashboardRepository {
  constructor(private readonly prisma: PrismaService) {}

  findTeacherDeliveries(
    teacherId: string,
    schoolId: string,
    today: string,
  ): Promise<TeacherDeliveryRow[]> {
    const progressLessonFilter = releasedStudentLessonFilter();
    return this.prisma.$queryRaw<TeacherDeliveryRow[]>(Prisma.sql`
      WITH ${teacherDeliveriesCte(teacherId, schoolId)},
      ${activeEnrollmentsCte('teacher_deliveries')},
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
         AND ${progressLessonFilter}
        GROUP BY td.delivery_id
      ),
      released_lesson_counts AS (
        SELECT td.delivery_id, COUNT(l.id) AS released_lessons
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
        WHERE ${subscriptionStatusSql('subscription', SubscriptionStatus.ACTIVE, asDate(today))}
          -- Reporting, not validity: only current terms ending inside the notice period.
          AND subscription.end_date <= ${today}::date + ${SUBSCRIPTION_NOTICE_DAYS}::int
        GROUP BY td.delivery_id
      )
      SELECT
        td.delivery_id::text AS "deliveryId",
        td.label AS "label",
        td.academic_year AS "academicYear",
        td.course_id::text AS "courseId",
        td.course_title AS "courseTitle",
        td.school_id::text AS "schoolId",
        td.school_name AS "schoolName",
        COALESCE(enrollment_counts.enrolled_students, 0)::bigint AS "enrolledStudents",
        COALESCE(progress_counts.average_progress_percent, 0)::int AS "averageProgressPercent",
        COALESCE(ungraded_submission_counts.ungraded_submissions, 0)::bigint AS "ungradedSubmissions",
        COALESCE(released_lesson_counts.released_lessons, 0)::bigint AS "releasedLessons",
        COALESCE(total_lesson_counts.total_lessons, 0)::bigint AS "totalLessons",
        CASE
          WHEN COALESCE(enrollment_counts.enrolled_students, 0) > 0
            AND COALESCE(released_lesson_counts.released_lessons, 0) = 0
            THEN 'NOTHING_RELEASED'
          WHEN COALESCE(enrollment_counts.enrolled_students, 0) > 0
            AND COALESCE(released_lesson_counts.released_lessons, 0) > 0
            AND released_lesson_counts.released_lessons < total_lesson_counts.total_lessons
            AND COALESCE(completed_released_lesson_counts.completed_released_lessons, 0)::numeric
              >= enrollment_counts.enrolled_students
                * released_lesson_counts.released_lessons
                * ${RELEASE_NUDGE_THRESHOLD}::numeric
            THEN 'RUNNING_OUT'
          ELSE NULL
        END AS "releaseNudge",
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
        SELECT released.delivery_id, COUNT(*)::bigint AS completed_lessons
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
      )
      SELECT
        delivery.delivery_id::text AS "deliveryId",
        delivery.delivery_label AS "deliveryLabel",
        delivery.course_id::text AS "courseId",
        delivery.course_title AS "courseTitle",
        delivery.has_access AS "hasAccess",
        COALESCE(completed_counts.completed_lessons, 0)::bigint AS "completedLessons",
        COALESCE(released_counts.released_lessons, 0)::bigint AS "releasedLessons",
        next_lesson.lesson_id::text AS "nextLessonId",
        next_lesson.module_id::text AS "nextModuleId",
        next_lesson.lesson_title AS "nextLessonTitle",
        next_lesson.module_title AS "nextModuleTitle"
      FROM student_deliveries delivery
      LEFT JOIN released_counts ON released_counts.delivery_id = delivery.delivery_id
      LEFT JOIN completed_counts ON completed_counts.delivery_id = delivery.delivery_id
      LEFT JOIN next_lessons next_lesson
        ON next_lesson.delivery_id = delivery.delivery_id
       AND next_lesson.position = 1
      ORDER BY delivery.course_title ASC, delivery.delivery_label ASC, delivery.delivery_id ASC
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
        LEFT JOIN submissions submission
          ON submission.assignment_id = assignment.id
         AND submission.delivery_id = assignment.delivery_id
         AND submission.student_id = ${studentId}::uuid
        WHERE assignment.status = ${AssignmentStatus.PUBLISHED}::assignment_status
          AND submission.id IS NULL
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
        AND ${studentGradeVisibleSql('assignment', 'submission', now)}
      ORDER BY submission.graded_at DESC, submission.id ASC
      LIMIT ${RECENT_GRADES_LIMIT}
    `);
  }

  getTeacherToGrade(teacherId: string, schoolId: string): Promise<TeacherToGradeRow[]> {
    return this.prisma.$queryRaw<TeacherToGradeRow[]>(Prisma.sql`
      WITH ${teacherDeliveriesCte(teacherId, schoolId)},
      ${activeEnrollmentsCte('teacher_deliveries')}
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

  getTeacherDueSoon(
    teacherId: string,
    schoolId: string,
    now: Date,
    dueSoonEnd: Date,
  ): Promise<TeacherAssignmentRow[]> {
    return this.prisma.$queryRaw<TeacherAssignmentRow[]>(Prisma.sql`
      WITH ${teacherDeliveriesCte(teacherId, schoolId)},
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
    now: Date,
    overdueStart: Date,
  ): Promise<TeacherAssignmentRow[]> {
    return this.prisma.$queryRaw<TeacherAssignmentRow[]>(Prisma.sql`
      WITH ${teacherDeliveriesCte(teacherId, schoolId)},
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

  getTeacherDrafts(teacherId: string, schoolId: string): Promise<TeacherDraftRow[]> {
    return this.prisma.$queryRaw<TeacherDraftRow[]>(Prisma.sql`
      WITH ${teacherDeliveriesCte(teacherId, schoolId)}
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
    now: Date,
    inactivityCutoff: Date,
  ): Promise<TeacherStudentAttentionRow[]> {
    const lessonFilter = releasedStudentLessonFilter();
    return this.prisma.$queryRaw<TeacherStudentAttentionRow[]>(Prisma.sql`
      WITH ${teacherDeliveriesCte(teacherId, schoolId)},
      active_enrollments AS (
        SELECT e.id AS enrollment_id, e.delivery_id, e.student_id, e.enrolled_at
        FROM delivery_enrollments e
        JOIN teacher_deliveries td ON td.delivery_id = e.delivery_id
        JOIN users student
          ON student.id = e.student_id
         AND ${activeUserSql('student')}
         AND student.user_type = 'STUDENT'::user_type
        WHERE ${activeEnrollmentSql('e')}
      ),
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
         AND assignment.status = ${AssignmentStatus.PUBLISHED}::assignment_status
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
          COALESCE(released_count.released_count, 0) AS released_count,
          metrics.completed_count,
          metrics.overdue_count
        FROM enrollment_metrics metrics
        LEFT JOIN released_lesson_counts released_count
          ON released_count.delivery_id = metrics.delivery_id
      ),
      candidates AS (
        SELECT
          activity.student_id,
          student.name AS student_name,
          td.delivery_id,
          td.label AS delivery_label,
          td.course_title,
          CASE
            WHEN activity.overdue_count >= 1 THEN 'OVERDUE_NOT_SUBMITTED'
            ELSE 'INACTIVE'
          END AS reason,
          activity.last_activity_at,
          activity.overdue_count
        FROM enrollment_activity activity
        JOIN users student ON student.id = activity.student_id
        JOIN teacher_deliveries td ON td.delivery_id = activity.delivery_id
        WHERE activity.overdue_count >= 1
           OR (
             activity.released_count > activity.completed_count
             AND activity.last_activity_at < ${inactivityCutoff}::timestamptz
           )
      )
      SELECT
        COUNT(*) OVER ()::bigint AS total,
        candidate.student_id::text AS "studentId",
        candidate.student_name AS "studentName",
        candidate.delivery_id::text AS "deliveryId",
        candidate.delivery_label AS "deliveryLabel",
        candidate.course_title AS "courseTitle",
        candidate.reason AS reason,
        CASE WHEN candidate.reason = 'INACTIVE' THEN candidate.last_activity_at ELSE NULL END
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

  async getAdminSummary(today: string): Promise<AdminSummary> {
    const subscriptionValidity = subscriptionStatusWhere(
      SubscriptionStatus.ACTIVE,
      dateValue(today),
    );
    const activeSchool = { is: { status: SchoolStatus.ACTIVE } };

    const [validSubscriptions, schoolsWithValidSubscription, activeTeachers, activeStudents] =
      await Promise.all([
        this.prisma.subscription.count({
          where: {
            ...subscriptionValidity,
            school: activeSchool,
          },
        }),
        this.prisma.school.count({
          where: {
            status: SchoolStatus.ACTIVE,
            subscriptions: { some: subscriptionValidity },
          },
        }),
        this.prisma.user.count({
          where: {
            status: UserStatus.ACTIVE,
            userType: UserType.SCHOOL_STAFF,
            role: { is: { key: 'teacher' } },
            school: activeSchool,
          },
        }),
        this.prisma.user.count({
          where: {
            status: UserStatus.ACTIVE,
            userType: UserType.STUDENT,
            role: { is: { key: 'student' } },
            school: activeSchool,
          },
        }),
      ]);

    return {
      schoolsWithValidSubscription,
      validSubscriptions,
      activeTeachers,
      activeStudents,
    };
  }

  getExpiringSubscriptions(today: string): Promise<AttentionList<ExpiringSubscriptionRow>> {
    return this.queryAttentionList<ExpiringSubscriptionRow>(
      Prisma.sql`
        candidates AS (
        SELECT
          s.school_id AS "schoolId",
          school.name AS "schoolName",
          s.course_id AS "courseId",
          course.title AS "courseTitle",
          s.id AS "subscriptionId",
          to_char(s.end_date, 'YYYY-MM-DD') AS "endDate",
          (s.end_date - ${today}::date)::int AS "daysLeft"
        FROM subscriptions s
        JOIN schools school ON school.id = s.school_id AND ${activeSchoolSql('school')}
        JOIN courses course ON course.id = s.course_id
        WHERE ${subscriptionStatusSql('s', SubscriptionStatus.ACTIVE, asDate(today))}
          -- Reporting, not validity: only current terms ending inside the expiring window.
          AND s.end_date <= ${today}::date + ${EXPIRING_WINDOW_DAYS}::int
        )
      `,
      Prisma.sql`*`,
      Prisma.sql`"endDate" ASC, "schoolName" ASC`,
    );
  }

  getRecentlyExpired(today: string): Promise<AttentionList<RecentlyExpiredSubscriptionRow>> {
    return this.queryAttentionList<RecentlyExpiredSubscriptionRow>(
      Prisma.sql`
        latest_subscriptions AS (
        SELECT DISTINCT ON (s.school_id, s.course_id)
          s.id,
          s.school_id,
          s.course_id,
          s.end_date
        FROM subscriptions s
        ORDER BY s.school_id, s.course_id, s.end_date DESC
      ),
      candidates AS (
        SELECT
          latest.school_id AS "schoolId",
          school.name AS "schoolName",
          latest.course_id AS "courseId",
          course.title AS "courseTitle",
          latest.id AS "subscriptionId",
          to_char(latest.end_date, 'YYYY-MM-DD') AS "endDate",
          (${today}::date - latest.end_date)::int AS "daysSinceExpiry"
        FROM latest_subscriptions latest
        JOIN schools school ON school.id = latest.school_id AND ${activeSchoolSql('school')}
        JOIN courses course ON course.id = latest.course_id
        WHERE ${subscriptionStatusSql('latest', SubscriptionStatus.EXPIRED, asDate(today))}
          -- Reporting, not validity: only terms that ended inside the recently-expired window.
          AND latest.end_date >= ${today}::date - ${RECENTLY_EXPIRED_WINDOW_DAYS}::int
        )
      `,
      Prisma.sql`*`,
      Prisma.sql`"endDate" DESC, "schoolName" ASC`,
    );
  }

  getSetupIncomplete(today: string): Promise<AttentionList<SetupIncompleteRow>> {
    return this.queryAttentionList<SetupIncompleteRow>(
      Prisma.sql`
        eligible_subscriptions AS (
        SELECT
          s.id AS subscription_id,
          s.school_id,
          school.name AS school_name,
          s.course_id,
          course.title AS course_title,
          s.start_date
        FROM subscriptions s
        JOIN schools school ON school.id = s.school_id AND ${activeSchoolSql('school')}
        JOIN courses course ON course.id = s.course_id
        WHERE ${subscriptionStatusSql('s', SubscriptionStatus.ACTIVE, asDate(today))}
          -- Reporting, not validity: give new terms a setup grace period before flagging them.
          AND s.start_date < ${today}::date - ${SETUP_GRACE_DAYS}::int
      ),
      active_deliveries AS (
        SELECT
          eligible.*,
          delivery.id AS delivery_id,
          EXISTS (
            SELECT 1
            FROM delivery_teachers dt
            JOIN users teacher ON teacher.id = dt.teacher_id
            WHERE dt.delivery_id = delivery.id
              -- Active delivery assignment; canonical rule: access/delivery-visibility.ts
              AND dt.removed_at IS NULL
              AND ${activeUserSql('teacher')}
          ) AS has_active_teacher,
          EXISTS (
            SELECT 1
            FROM delivery_enrollments enrollment
            WHERE enrollment.delivery_id = delivery.id
              AND ${activeEnrollmentSql('enrollment')}
          ) AS has_active_students
        FROM eligible_subscriptions eligible
        JOIN deliveries delivery
          ON delivery.school_id = eligible.school_id
          AND delivery.course_id = eligible.course_id
          AND ${activeDeliverySql('delivery')}
      ),
      candidates AS (
        SELECT
          eligible.school_id AS "schoolId",
          eligible.school_name AS "schoolName",
          eligible.course_id AS "courseId",
          eligible.course_title AS "courseTitle",
          eligible.subscription_id AS "subscriptionId",
          NULL::uuid AS "deliveryId",
          'NO_DELIVERY'::text AS reason,
          eligible.start_date
        FROM eligible_subscriptions eligible
        WHERE NOT EXISTS (
          SELECT 1
          FROM deliveries delivery
          WHERE delivery.school_id = eligible.school_id
            AND delivery.course_id = eligible.course_id
            AND ${activeDeliverySql('delivery')}
        )

        UNION ALL

        SELECT
          active.school_id AS "schoolId",
          active.school_name AS "schoolName",
          active.course_id AS "courseId",
          active.course_title AS "courseTitle",
          active.subscription_id AS "subscriptionId",
          active.delivery_id AS "deliveryId",
          CASE
            WHEN NOT active.has_active_teacher THEN 'NO_TEACHER'
            ELSE 'NO_STUDENTS'
          END AS reason,
          active.start_date
        FROM active_deliveries active
        WHERE NOT active.has_active_teacher OR NOT active.has_active_students
        )
      `,
      Prisma.sql`"schoolId", "schoolName", "courseId", "courseTitle", "subscriptionId", "deliveryId", reason`,
      Prisma.sql`start_date ASC, "schoolName" ASC`,
    );
  }

  getDeliveryCapReached(today: string): Promise<AttentionList<DeliveryCapReachedRow>> {
    return this.queryAttentionList<DeliveryCapReachedRow>(
      Prisma.sql`
        candidates AS (
        SELECT
          s.school_id AS "schoolId",
          school.name AS "schoolName",
          s.course_id AS "courseId",
          course.title AS "courseTitle",
          s.id AS "subscriptionId",
          count(delivery.id)::int AS "activeDeliveries",
          s.max_deliveries AS "maxDeliveries"
        FROM subscriptions s
        JOIN schools school ON school.id = s.school_id AND ${activeSchoolSql('school')}
        JOIN courses course ON course.id = s.course_id
        LEFT JOIN deliveries delivery
          ON delivery.school_id = s.school_id
          AND delivery.course_id = s.course_id
          AND ${activeDeliverySql('delivery')}
        WHERE ${subscriptionStatusSql('s', SubscriptionStatus.ACTIVE, asDate(today))}
        GROUP BY s.id, school.name, course.title
        HAVING count(delivery.id) >= s.max_deliveries
        )
      `,
      Prisma.sql`*`,
      Prisma.sql`"schoolName" ASC`,
    );
  }

  getProblemAssets(timeoutMinutes: number): Promise<AttentionList<ProblemAssetRow>> {
    return this.queryAttentionList<ProblemAssetRow>(
      Prisma.sql`
        latest_files AS (
        SELECT DISTINCT ON (file.asset_id)
          file.asset_id,
          file.status,
          file.updated_at
        FROM asset_files file
        ORDER BY file.asset_id, file.created_at DESC, file.id DESC
      ),
      candidates AS (
        SELECT
          asset.id AS "assetId",
          asset.title,
          asset.type::text AS type,
          CASE
            WHEN latest.status = ${AssetFileStatus.FAILED}::asset_file_status THEN 'FAILED'
            ELSE 'STUCK_PROCESSING'
          END AS reason,
          latest.updated_at AS since
        FROM latest_files latest
        JOIN assets asset ON asset.id = latest.asset_id
        WHERE latest.status = ${AssetFileStatus.FAILED}::asset_file_status
          OR (
            latest.status = ${AssetFileStatus.PROCESSING}::asset_file_status
            AND latest.updated_at < now() - (${timeoutMinutes} * interval '1 minute')
          )
        )
      `,
      Prisma.sql`*`,
      Prisma.sql`since ASC`,
    );
  }

  private async queryAttentionList<Row>(
    candidateCtes: Prisma.Sql,
    pageColumns: Prisma.Sql,
    orderBy: Prisma.Sql,
  ): Promise<AttentionList<Row>> {
    const [row] = await this.prisma.$queryRaw<{ total: bigint; items: Row[] }[]>(Prisma.sql`
      WITH ${candidateCtes},
      page AS (
        SELECT ${pageColumns}
        FROM candidates
        ORDER BY ${orderBy}
        LIMIT ${ATTENTION_LIST_LIMIT}
      )
      SELECT
        (SELECT count(*) FROM candidates)::bigint AS total,
        COALESCE((SELECT json_agg(to_jsonb(page)) FROM page), '[]'::json) AS items
    `);
    if (!row) {
      throw new Error('Attention list query returned no result');
    }
    return { total: Number(row.total), items: row.items };
  }

  async getStorageCleanup(): Promise<{ pending: number; oldestQueuedAt: Date | null }> {
    const [row] = await this.prisma.$queryRaw<{ pending: bigint; oldestQueuedAt: Date | null }[]>`
      SELECT count(*)::bigint AS pending, min(queued_at) AS "oldestQueuedAt"
      FROM storage_cleanup_queue
      WHERE done_at IS NULL
    `;
    if (!row) {
      throw new Error('Storage cleanup query returned no result');
    }
    return {
      pending: Number(row.pending),
      oldestQueuedAt: row.oldestQueuedAt,
    };
  }
}

function dateValue(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

/** The business date the service read once, as a SQL date, so every query in a response uses the same day. */
function asDate(today: string): Prisma.Sql {
  return Prisma.sql`${today}::date`;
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
        AND ${activeEnrollmentSql('enrollment')}
    )
  `;
}

function teacherDeliveriesCte(teacherId: string, schoolId: string): Prisma.Sql {
  return Prisma.sql`
    teacher_deliveries AS (
      SELECT
        d.id AS delivery_id,
        d.label,
        d.academic_year,
        d.course_id,
        course.title AS course_title,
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
    )
  `;
}

function activeEnrollmentsCte(
  deliveryScope: 'teacher_deliveries' | 'candidate_deliveries',
): Prisma.Sql {
  const deliveryScopeTable =
    deliveryScope === 'teacher_deliveries'
      ? Prisma.sql`teacher_deliveries`
      : Prisma.sql`candidate_deliveries`;
  return Prisma.sql`
    active_enrollments AS (
      SELECT e.delivery_id, e.student_id
      FROM delivery_enrollments e
      JOIN ${deliveryScopeTable} scope ON scope.delivery_id = e.delivery_id
      JOIN users student
        ON student.id = e.student_id
       AND ${activeUserSql('student')}
       AND student.user_type = 'STUDENT'::user_type
      WHERE ${activeEnrollmentSql('e')}
    )
  `;
}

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
      WHERE assignment.status = ${AssignmentStatus.PUBLISHED}::assignment_status
        AND ${predicate}
    )
  `;
}

function teacherAssignmentCountCtes(): Prisma.Sql {
  return Prisma.sql`
    candidate_deliveries AS (
      SELECT DISTINCT delivery_id
      FROM candidate_assignments
    ),
    ${activeEnrollmentsCte('candidate_deliveries')},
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
