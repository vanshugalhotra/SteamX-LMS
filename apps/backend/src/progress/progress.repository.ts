/** Reads delivery-scoped progress using page-level and grouped aggregate queries. */
import { Injectable } from '@nestjs/common';
import { EnrollmentStatus, Prisma, SubmissionStatus } from '../generated/prisma/client.js';
import {
  countedAssignmentSql,
  releasedStudentLessonFilter,
} from '../entitlement/learning-visibility.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ilikeSql } from '../common/query/text-search.js';
import { sqlOrder, type SortOption } from '../common/query/sort.js';
import type { ProgressQueryDto, ProgressSortKey } from './dto/progress-query.dto.js';

export type ProgressStudentRecord = {
  id: string;
  name: string;
  steamxId: string;
  className: string;
  sectionName: string;
};

export type ProgressStudentPageRecord = ProgressStudentRecord & { mustChangePassword: boolean };

export type ProgressLessonCountRecord = {
  studentId: string;
  lessonsCompleted: number;
  lessonsTotal: number;
};

export type ProgressAssignmentCountRecord = {
  studentId: string;
  notSubmitted: number;
  submitted: number;
  graded: number;
  gradePercents: number[];
};

export type ProgressLessonRecord = {
  moduleTitle: string;
  lessonTitle: string;
  completedAt: Date | null;
};

/** Submission columns are all NULL when the student has no submission (LEFT JOIN miss). */
export type ProgressAssignmentRecord = {
  id: string;
  title: string;
  dueAt: Date | null;
} & (
  | {
      submissionId: null;
      status: null;
      submittedAt: null;
      dueAtAtSubmission: null;
      gradePercent: null;
      gradedById: null;
      feedback: null;
    }
  | {
      submissionId: string;
      status: SubmissionStatus;
      submittedAt: Date;
      dueAtAtSubmission: Date | null;
      gradePercent: number | null;
      gradedById: string | null;
      feedback: string | null;
    }
);

/** An empty page returns one totals row whose student columns are all NULL. */
type ProgressStudentPageRow = { total: number } & (
  | { studentId: null }
  | {
      studentId: string;
      name: string;
      steamxId: string;
      className: string;
      sectionName: string;
      mustChangePassword: boolean;
    }
);

// Column names refer to the `filtered` CTE in findStudentPage. Completion ties stay alphabetical.
const PROGRESS_SORTS: Record<ProgressSortKey, SortOption<Prisma.Sql>> = {
  name: { defaultOrder: 'asc', orderBy: (order) => Prisma.sql`name ${sqlOrder(order)}` },
  class: {
    defaultOrder: 'asc',
    orderBy: (order) =>
      Prisma.sql`class_name ${sqlOrder(order)}, section_name ${sqlOrder(order)}, name ${sqlOrder(order)}`,
  },
  completion: {
    defaultOrder: 'asc',
    orderBy: (order) => Prisma.sql`lessons_completed ${sqlOrder(order)}, name ASC`,
  },
};

/** Owns read-only progress data access for the teacher progress feature. */
@Injectable()
export class ProgressRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Loads one sorted enrollment page and its filtered total in a single query.
   * Completed-lesson counts are computed for the whole filtered roster so `completion` can sort
   * before paging; they use the same released-lesson rule as findLessonCounts.
   */
  async findStudentPage(
    deliveryId: string,
    schoolId: string,
    status: EnrollmentStatus,
    query: ProgressQueryDto,
  ): Promise<{ items: ProgressStudentPageRecord[]; total: number }> {
    const sort = PROGRESS_SORTS[query.sort];
    const order = query.order ?? sort.defaultOrder;
    const orderBy = Prisma.sql`${sort.orderBy(order)}, student_id ${sqlOrder(order)}`;
    const classFilter =
      query.classSectionId === undefined
        ? Prisma.empty
        : Prisma.sql`AND sp.class_section_id = ${query.classSectionId}::uuid`;
    const searchFilter = query.q
      ? Prisma.sql`AND (${ilikeSql(Prisma.sql`u.name`, query.q)} OR ${ilikeSql(Prisma.sql`u.steamx_id`, query.q)})`
      : Prisma.empty;
    const rows = await this.prisma.$queryRaw<ProgressStudentPageRow[]>(Prisma.sql`
      WITH completed AS (
        SELECT lc.student_id, COUNT(DISTINCT lc.lesson_id)::int AS lessons_completed
        FROM lesson_completions lc
        JOIN delivery_lesson_releases r
          ON r.delivery_id = lc.delivery_id
         AND r.lesson_id = lc.lesson_id
        JOIN lessons l
          ON l.id = r.lesson_id
         AND l.course_id = r.course_id
         AND ${releasedStudentLessonFilter()}
        WHERE lc.delivery_id = ${deliveryId}::uuid
        GROUP BY lc.student_id
      ),
      filtered AS (
        SELECT
          e.student_id,
          u.name,
          u.steamx_id,
          u.must_change_password,
          cs.class_name,
          cs.section_name,
          COALESCE(completed.lessons_completed, 0) AS lessons_completed
        FROM delivery_enrollments e
        JOIN student_profiles sp
          ON sp.user_id = e.student_id
         AND sp.school_id = e.school_id
        JOIN users u
          ON u.id = sp.user_id
         AND u.user_type = 'STUDENT'::user_type
        JOIN class_sections cs
          ON cs.id = sp.class_section_id
         AND cs.school_id = sp.school_id
        LEFT JOIN completed ON completed.student_id = e.student_id
        WHERE e.delivery_id = ${deliveryId}::uuid
          AND e.school_id = ${schoolId}::uuid
          AND e.status = ${status}::enrollment_status
          ${classFilter}
          ${searchFilter}
      ),
      page_rows AS (
        SELECT
          student_id,
          name,
          steamx_id,
          class_name,
          section_name,
          must_change_password,
          ROW_NUMBER() OVER (ORDER BY ${orderBy}) AS position
        FROM filtered
        ORDER BY ${orderBy}
        LIMIT ${query.limit}
        OFFSET ${(query.page - 1) * query.limit}
      ),
      totals AS (
        SELECT COUNT(*)::int AS total FROM filtered
      )
      SELECT
        page_rows.student_id::text AS "studentId",
        page_rows.name AS "name",
        page_rows.steamx_id AS "steamxId",
        page_rows.class_name AS "className",
        page_rows.section_name AS "sectionName",
        page_rows.must_change_password AS "mustChangePassword",
        totals.total AS "total"
      FROM totals
      LEFT JOIN page_rows ON TRUE
      ORDER BY page_rows.position ASC NULLS LAST
    `);

    const total = rows[0]?.total ?? 0;
    const items = rows.flatMap((row) =>
      row.studentId === null
        ? []
        : [
            {
              id: row.studentId,
              name: row.name,
              steamxId: row.steamxId,
              className: row.className,
              sectionName: row.sectionName,
              mustChangePassword: row.mustChangePassword,
            },
          ],
    );

    return { items, total };
  }

  /** Groups released student lesson totals and completions for only the requested students. */
  findLessonCounts(
    deliveryId: string,
    courseId: string,
    studentIds: string[],
  ): Promise<ProgressLessonCountRecord[]> {
    if (studentIds.length === 0) {
      return Promise.resolve([]);
    }

    const selectedStudents = Prisma.join(
      studentIds.map((studentId) => Prisma.sql`(${studentId}::uuid)`),
    );
    const lessonFilter = releasedStudentLessonFilter();
    return this.prisma.$queryRaw<ProgressLessonCountRecord[]>(Prisma.sql`
      WITH selected_students(student_id) AS (VALUES ${selectedStudents})
      SELECT
        students.student_id::text AS "studentId",
        COUNT(DISTINCT l.id)::int AS "lessonsTotal",
        COUNT(DISTINCT lc.lesson_id)::int AS "lessonsCompleted"
      FROM selected_students students
      LEFT JOIN delivery_lesson_releases r
        ON r.delivery_id = ${deliveryId}::uuid
       AND r.course_id = ${courseId}::uuid
      LEFT JOIN lessons l
        ON l.id = r.lesson_id
       AND l.course_id = r.course_id
       AND ${lessonFilter}
      LEFT JOIN lesson_completions lc
        ON lc.delivery_id = ${deliveryId}::uuid
       AND lc.student_id = students.student_id
       AND lc.lesson_id = l.id
      GROUP BY students.student_id
    `);
  }

  /** Groups counted-assignment states and grade averages for only the requested students. */
  findAssignmentCounts(
    deliveryId: string,
    studentIds: string[],
  ): Promise<ProgressAssignmentCountRecord[]> {
    if (studentIds.length === 0) {
      return Promise.resolve([]);
    }

    const selectedStudents = Prisma.join(
      studentIds.map((studentId) => Prisma.sql`(${studentId}::uuid)`),
    );
    return this.prisma.$queryRaw<ProgressAssignmentCountRecord[]>(Prisma.sql`
      WITH selected_students(student_id) AS (VALUES ${selectedStudents})
      SELECT
        students.student_id::text AS "studentId",
        COUNT(a.id) FILTER (WHERE a.id IS NOT NULL AND s.id IS NULL)::int AS "notSubmitted",
        COUNT(s.id) FILTER (WHERE s.status = ${SubmissionStatus.SUBMITTED})::int AS "submitted",
        COUNT(s.id) FILTER (WHERE s.status = ${SubmissionStatus.GRADED})::int AS "graded",
        COALESCE(
          ARRAY_AGG(s.grade_percent::float8 ORDER BY s.graded_at DESC, a.id ASC)
            FILTER (WHERE s.status = ${SubmissionStatus.GRADED}),
          ARRAY[]::float8[]
        ) AS "gradePercents"
      FROM selected_students students
      LEFT JOIN assignments a
        ON a.delivery_id = ${deliveryId}::uuid
       AND ${countedAssignmentSql('a', Prisma.sql`students.student_id`)}
      LEFT JOIN submissions s
        ON s.assignment_id = a.id
       AND s.student_id = students.student_id
      GROUP BY students.student_id
    `);
  }

  /** Finds a student only when an enrollment record links them to the scoped delivery. */
  findEnrolledStudent(
    deliveryId: string,
    schoolId: string,
    studentId: string,
  ): Promise<ProgressStudentRecord | null> {
    return this.prisma
      .$queryRaw<ProgressStudentRecord[]>(
        Prisma.sql`
      SELECT
        u.id::text AS id,
        u.name AS name,
        u.steamx_id AS "steamxId",
        cs.class_name AS "className",
        cs.section_name AS "sectionName"
      FROM delivery_enrollments e
      JOIN student_profiles sp
        ON sp.user_id = e.student_id
       AND sp.school_id = e.school_id
      JOIN users u
        ON u.id = sp.user_id
       AND u.user_type = 'STUDENT'::user_type
      JOIN class_sections cs
        ON cs.id = sp.class_section_id
       AND cs.school_id = sp.school_id
      WHERE e.delivery_id = ${deliveryId}::uuid
        AND e.school_id = ${schoolId}::uuid
        AND e.student_id = ${studentId}::uuid
      LIMIT 1
    `,
      )
      .then((rows) => rows[0] ?? null);
  }

  /** Lists the released student lessons and completion timestamps for one enrolled student. */
  findStudentLessons(
    deliveryId: string,
    courseId: string,
    studentId: string,
  ): Promise<ProgressLessonRecord[]> {
    const lessonFilter = releasedStudentLessonFilter();
    return this.prisma.$queryRaw<ProgressLessonRecord[]>(Prisma.sql`
      SELECT
        m.title AS "moduleTitle",
        l.title AS "lessonTitle",
        lc.completed_at AS "completedAt"
      FROM delivery_lesson_releases r
      JOIN lessons l
        ON l.id = r.lesson_id
       AND l.course_id = r.course_id
       AND ${lessonFilter}
      JOIN modules m
        ON m.id = l.module_id
       AND m.course_id = l.course_id
      LEFT JOIN lesson_completions lc
        ON lc.delivery_id = r.delivery_id
       AND lc.student_id = ${studentId}::uuid
       AND lc.lesson_id = l.id
      WHERE r.delivery_id = ${deliveryId}::uuid
        AND r.course_id = ${courseId}::uuid
      ORDER BY m.position ASC, m.id ASC, l.position ASC, l.id ASC
    `);
  }

  /** Lists the student's counted assignments with submission state, grade and feedback, without answers. */
  findStudentAssignments(
    deliveryId: string,
    studentId: string,
  ): Promise<ProgressAssignmentRecord[]> {
    return this.prisma.$queryRaw<ProgressAssignmentRecord[]>(Prisma.sql`
      SELECT
        a.id::text AS id,
        a.title AS title,
        a.due_at AS "dueAt",
        s.id::text AS "submissionId",
        s.status AS "status",
        s.submitted_at AS "submittedAt",
        s.due_at_at_submission AS "dueAtAtSubmission",
        s.grade_percent::float8 AS "gradePercent",
        s.graded_by_id::text AS "gradedById",
        s.overall_feedback AS "feedback"
      FROM assignments a
      LEFT JOIN submissions s
        ON s.assignment_id = a.id
       AND s.student_id = ${studentId}::uuid
      WHERE a.delivery_id = ${deliveryId}::uuid
        AND ${countedAssignmentSql('a', Prisma.sql`${studentId}::uuid`)}
      ORDER BY a.title ASC, a.id ASC
    `);
  }
}
