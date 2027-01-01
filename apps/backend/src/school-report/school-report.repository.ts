/** Reads everything one school's report is built from. The number of queries does not depend on its size. */
import { Injectable } from '@nestjs/common';
import {
  EXPIRING_WINDOW_DAYS,
  RECENTLY_EXPIRED_WINDOW_DAYS,
  SETUP_GRACE_DAYS,
} from '../config/app-constants.js';
import { activeEnrollmentSql, activeUserSql } from '../entitlement/status-rules.js';
import {
  businessDateSql,
  renewedWithoutGapSql,
  SubscriptionStatus,
  subscriptionStatusSql,
} from '../entitlement/subscription-term.js';
import {
  ContentStatus,
  type DeliveryStatus,
  Prisma,
  UserStatus,
  UserType,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type ReportPeople = { students: number; teachers: number; classSections: number };

export type ReportSubscriptionRecord = {
  id: string;
  courseId: string;
  courseTitle: string;
  startDate: string;
  endDate: string;
  maxDeliveries: number;
  /** Current, ends within the notice window, and the next day is not covered. */
  endingSoon: boolean;
  /** The last one of its course, and ended within the notice window. */
  recentlyExpired: boolean;
  /** Current, and old enough that deliveries should be set up. */
  setupDue: boolean;
};

export type ReportDeliveryRecord = {
  id: string;
  courseId: string;
  courseTitle: string;
  label: string;
  academicYear: string;
  status: DeliveryStatus;
  teachers: string[];
  studentCount: number;
};

export type ReportModuleRecord = {
  id: string;
  courseId: string;
  title: string;
  /** Lessons a teacher can mark as taught today. */
  lessonCount: number;
};

export type ReportTeachingRecord = {
  deliveryId: string;
  moduleId: string;
  taught: number;
  taughtInPeriod: number;
  /** Part of `taught`: lessons archived since, so they are missing from the module's `lessonCount`. */
  taughtRetired: number;
  lastTaughtOn: string;
};

@Injectable()
export class SchoolReportRepository {
  constructor(private readonly prisma: PrismaService) {}

  async countPeople(schoolId: string): Promise<ReportPeople> {
    const countUsers = (userType: UserType) =>
      this.prisma.user.count({ where: { schoolId, userType, status: UserStatus.ACTIVE } });
    const [students, teachers, classSections] = await Promise.all([
      countUsers(UserType.STUDENT),
      countUsers(UserType.SCHOOL_STAFF),
      this.prisma.classSection.count({ where: { schoolId } }),
    ]);
    return { students, teachers, classSections };
  }

  /** Lists every subscription of the school, oldest first. The flags match the admin dashboard's alerts. */
  findSubscriptions(schoolId: string, today: string): Promise<ReportSubscriptionRecord[]> {
    const todaySql = businessDateSql(today);
    const isActive = subscriptionStatusSql('s', SubscriptionStatus.ACTIVE, todaySql);
    return this.prisma.$queryRaw<ReportSubscriptionRecord[]>(Prisma.sql`
      SELECT
        s.id::text AS id,
        s.course_id::text AS "courseId",
        course.title AS "courseTitle",
        to_char(s.start_date, 'YYYY-MM-DD') AS "startDate",
        to_char(s.end_date, 'YYYY-MM-DD') AS "endDate",
        s.max_deliveries AS "maxDeliveries",
        (
          ${isActive}
          AND s.end_date <= ${today}::date + ${EXPIRING_WINDOW_DAYS}::int
          AND NOT ${renewedWithoutGapSql('s')}
        ) AS "endingSoon",
        (
          ${subscriptionStatusSql('s', SubscriptionStatus.EXPIRED, todaySql)}
          AND s.end_date >= ${today}::date - ${RECENTLY_EXPIRED_WINDOW_DAYS}::int
          AND s.end_date = MAX(s.end_date) OVER (PARTITION BY s.course_id)
        ) AS "recentlyExpired",
        (
          ${isActive}
          AND s.start_date < ${today}::date - ${SETUP_GRACE_DAYS}::int
        ) AS "setupDue"
      FROM subscriptions s
      JOIN courses course ON course.id = s.course_id
      WHERE s.school_id = ${schoolId}::uuid
      ORDER BY s.start_date ASC
    `);
  }

  /** Lists every delivery of the school, by course and name. */
  findDeliveries(schoolId: string): Promise<ReportDeliveryRecord[]> {
    return this.prisma.$queryRaw<ReportDeliveryRecord[]>(Prisma.sql`
      SELECT
        d.id::text AS id,
        d.course_id::text AS "courseId",
        course.title AS "courseTitle",
        d.label AS label,
        d.academic_year AS "academicYear",
        d.status::text AS status,
        ARRAY(
          SELECT teacher.name
          FROM delivery_teachers dt
          JOIN users teacher ON teacher.id = dt.teacher_id
          WHERE dt.delivery_id = d.id
            -- Active delivery assignment; canonical rule: access/delivery-visibility.ts
            AND dt.removed_at IS NULL
            AND ${activeUserSql('teacher')}
          ORDER BY teacher.name ASC
        ) AS teachers,
        (
          SELECT COUNT(*)::int
          FROM delivery_enrollments enrollment
          WHERE enrollment.delivery_id = d.id
            AND ${activeEnrollmentSql('enrollment')}
        ) AS "studentCount"
      FROM deliveries d
      JOIN courses course ON course.id = d.course_id
      WHERE d.school_id = ${schoolId}::uuid
      ORDER BY d.label ASC, d.academic_year ASC, d.id ASC
    `);
  }

  /** Lists the modules of every course the school has or had, in course order. */
  findModules(schoolId: string): Promise<ReportModuleRecord[]> {
    return this.prisma.$queryRaw<ReportModuleRecord[]>(Prisma.sql`
      SELECT
        m.id::text AS id,
        m.course_id::text AS "courseId",
        m.title AS title,
        COUNT(l.id) FILTER (WHERE ${teachableLessonSql()})::int AS "lessonCount"
      FROM modules m
      LEFT JOIN lessons l ON l.module_id = m.id
      WHERE m.course_id IN (
        SELECT s.course_id FROM subscriptions s WHERE s.school_id = ${schoolId}::uuid
        UNION
        SELECT d.course_id FROM deliveries d WHERE d.school_id = ${schoolId}::uuid
      )
      GROUP BY m.id
      ORDER BY m.position ASC
    `);
  }

  /** Counts the taught marks of each delivery and module. Modules without marks have no row. */
  findTeachings(
    schoolId: string,
    { from, to }: { from?: string; to?: string },
  ): Promise<ReportTeachingRecord[]> {
    // ISO dates compare correctly as text, and text takes any year the API accepts.
    const inPeriod = Prisma.sql`(
      (${from ?? null}::text IS NULL OR marks.taught_on >= ${from ?? null}::text)
      AND (${to ?? null}::text IS NULL OR marks.taught_on <= ${to ?? null}::text)
    )`;
    return this.prisma.$queryRaw<ReportTeachingRecord[]>(Prisma.sql`
      WITH marks AS (
        SELECT
          t.delivery_id,
          l.module_id,
          -- The same time zone as business_today().
          to_char(t.taught_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS taught_on,
          (${teachableLessonSql()}) AS teachable
        FROM delivery_lesson_teachings t
        JOIN lessons l ON l.id = t.lesson_id
        JOIN modules m ON m.id = l.module_id
        WHERE t.school_id = ${schoolId}::uuid
      )
      SELECT
        marks.delivery_id::text AS "deliveryId",
        marks.module_id::text AS "moduleId",
        COUNT(*)::int AS taught,
        COUNT(*) FILTER (WHERE ${inPeriod})::int AS "taughtInPeriod",
        COUNT(*) FILTER (WHERE NOT marks.teachable)::int AS "taughtRetired",
        MAX(marks.taught_on) AS "lastTaughtOn"
      FROM marks
      GROUP BY marks.delivery_id, marks.module_id
    `);
  }
}

/** Lesson `l` of module `m` can be marked as taught; the same rule as DeliveryTeachingsService.markTaught. */
function teachableLessonSql(): Prisma.Sql {
  return Prisma.sql`
    l.status = ${ContentStatus.ACTIVE}::content_status
    AND m.status = ${ContentStatus.ACTIVE}::content_status
  `;
}
