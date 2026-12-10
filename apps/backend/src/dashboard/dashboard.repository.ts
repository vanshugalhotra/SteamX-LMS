import { Injectable } from '@nestjs/common';
import { AssetFileStatus, SchoolStatus, UserStatus, UserType } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  ATTENTION_LIST_LIMIT,
  EXPIRING_WINDOW_DAYS,
  RECENTLY_EXPIRED_WINDOW_DAYS,
  SETUP_GRACE_DAYS,
} from './dashboard.constants.js';
import type {
  AdminSummary,
  AttentionList,
  DeliveryCapReachedRow,
  ExpiringSubscriptionRow,
  ProblemAssetRow,
  RecentlyExpiredSubscriptionRow,
  SetupIncompleteRow,
} from './dashboard.types.js';

@Injectable()
export class DashboardRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getBusinessToday(): Promise<string> {
    const [row] = await this.prisma.$queryRaw<{ today: string }[]>`
      SELECT business_today()::text AS today
    `;
    if (!row) {
      throw new Error('business_today() did not return a date');
    }
    return row.today;
  }

  async getAdminSummary(): Promise<AdminSummary> {
    const [row] = await this.prisma.$queryRaw<{ today: string }[]>`
      SELECT business_today()::text AS today
    `;
    if (!row) {
      throw new Error('business_today() did not return a date');
    }

    const today = dateValue(row.today);
    const subscriptionValidity = {
      startDate: { lte: today },
      endDate: { gte: today },
    };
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

  async getExpiringSubscriptions(today: string): Promise<AttentionList<ExpiringSubscriptionRow>> {
    const [row] = await this.prisma.$queryRaw<
      { total: bigint; items: ExpiringSubscriptionRow[] }[]
    >`
      WITH candidates AS (
        SELECT
          s.school_id AS "schoolId",
          school.name AS "schoolName",
          s.course_id AS "courseId",
          course.title AS "courseTitle",
          s.id AS "subscriptionId",
          to_char(s.end_date, 'YYYY-MM-DD') AS "endDate",
          (s.end_date - ${today}::date)::int AS "daysLeft"
        FROM subscriptions s
        JOIN schools school ON school.id = s.school_id AND school.status = 'ACTIVE'
        JOIN courses course ON course.id = s.course_id
        WHERE s.start_date <= ${today}::date
          AND s.end_date >= ${today}::date
          AND s.end_date <= ${today}::date + ${EXPIRING_WINDOW_DAYS}::int
      ),
      page AS (
        SELECT *
        FROM candidates
        ORDER BY "endDate" ASC, "schoolName" ASC
        LIMIT ${ATTENTION_LIST_LIMIT}
      )
      SELECT
        (SELECT count(*) FROM candidates)::bigint AS total,
        COALESCE((SELECT json_agg(to_jsonb(page)) FROM page), '[]'::json) AS items
    `;
    if (!row) {
      throw new Error('Expiring subscriptions query returned no result');
    }
    return { total: Number(row.total), items: row.items };
  }

  async getRecentlyExpired(today: string): Promise<AttentionList<RecentlyExpiredSubscriptionRow>> {
    const [row] = await this.prisma.$queryRaw<
      { total: bigint; items: RecentlyExpiredSubscriptionRow[] }[]
    >`
      WITH latest_subscriptions AS (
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
        JOIN schools school ON school.id = latest.school_id AND school.status = 'ACTIVE'
        JOIN courses course ON course.id = latest.course_id
        WHERE latest.end_date < ${today}::date
          AND latest.end_date >= ${today}::date - ${RECENTLY_EXPIRED_WINDOW_DAYS}::int
      ),
      page AS (
        SELECT *
        FROM candidates
        ORDER BY "endDate" DESC, "schoolName" ASC
        LIMIT ${ATTENTION_LIST_LIMIT}
      )
      SELECT
        (SELECT count(*) FROM candidates)::bigint AS total,
        COALESCE((SELECT json_agg(to_jsonb(page)) FROM page), '[]'::json) AS items
    `;
    if (!row) {
      throw new Error('Recently expired subscriptions query returned no result');
    }
    return { total: Number(row.total), items: row.items };
  }

  async getSetupIncomplete(today: string): Promise<AttentionList<SetupIncompleteRow>> {
    const [row] = await this.prisma.$queryRaw<{ total: bigint; items: SetupIncompleteRow[] }[]>`
      WITH eligible_subscriptions AS (
        SELECT
          s.id AS subscription_id,
          s.school_id,
          school.name AS school_name,
          s.course_id,
          course.title AS course_title,
          s.start_date
        FROM subscriptions s
        JOIN schools school ON school.id = s.school_id AND school.status = 'ACTIVE'
        JOIN courses course ON course.id = s.course_id
        WHERE s.start_date <= ${today}::date
          AND s.end_date >= ${today}::date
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
              AND dt.removed_at IS NULL
              AND teacher.status = 'ACTIVE'
          ) AS has_active_teacher,
          EXISTS (
            SELECT 1
            FROM delivery_enrollments enrollment
            WHERE enrollment.delivery_id = delivery.id
              AND enrollment.status = 'ACTIVE'
          ) AS has_active_students
        FROM eligible_subscriptions eligible
        JOIN deliveries delivery
          ON delivery.school_id = eligible.school_id
          AND delivery.course_id = eligible.course_id
          AND delivery.status = 'ACTIVE'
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
            AND delivery.status = 'ACTIVE'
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
      ),
      page AS (
        SELECT
          "schoolId",
          "schoolName",
          "courseId",
          "courseTitle",
          "subscriptionId",
          "deliveryId",
          reason
        FROM candidates
        ORDER BY start_date ASC, "schoolName" ASC
        LIMIT ${ATTENTION_LIST_LIMIT}
      )
      SELECT
        (SELECT count(*) FROM candidates)::bigint AS total,
        COALESCE((SELECT json_agg(to_jsonb(page)) FROM page), '[]'::json) AS items
    `;
    if (!row) {
      throw new Error('Incomplete setup query returned no result');
    }
    return { total: Number(row.total), items: row.items };
  }

  async getDeliveryCapReached(today: string): Promise<AttentionList<DeliveryCapReachedRow>> {
    const [row] = await this.prisma.$queryRaw<{ total: bigint; items: DeliveryCapReachedRow[] }[]>`
      WITH candidates AS (
        SELECT
          s.school_id AS "schoolId",
          school.name AS "schoolName",
          s.course_id AS "courseId",
          course.title AS "courseTitle",
          s.id AS "subscriptionId",
          count(delivery.id)::int AS "activeDeliveries",
          s.max_deliveries AS "maxDeliveries"
        FROM subscriptions s
        JOIN schools school ON school.id = s.school_id AND school.status = 'ACTIVE'
        JOIN courses course ON course.id = s.course_id
        LEFT JOIN deliveries delivery
          ON delivery.school_id = s.school_id
          AND delivery.course_id = s.course_id
          AND delivery.status = 'ACTIVE'
        WHERE s.start_date <= ${today}::date
          AND s.end_date >= ${today}::date
        GROUP BY s.id, school.name, course.title
        HAVING count(delivery.id) >= s.max_deliveries
      ),
      page AS (
        SELECT *
        FROM candidates
        ORDER BY "schoolName" ASC
        LIMIT ${ATTENTION_LIST_LIMIT}
      )
      SELECT
        (SELECT count(*) FROM candidates)::bigint AS total,
        COALESCE((SELECT json_agg(to_jsonb(page)) FROM page), '[]'::json) AS items
    `;
    if (!row) {
      throw new Error('Delivery cap query returned no result');
    }
    return { total: Number(row.total), items: row.items };
  }

  async getProblemAssets(timeoutMinutes: number): Promise<AttentionList<ProblemAssetRow>> {
    const [row] = await this.prisma.$queryRaw<{ total: bigint; items: ProblemAssetRow[] }[]>`
      WITH latest_files AS (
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
            WHEN latest.status = ${AssetFileStatus.FAILED} THEN 'FAILED'
            ELSE 'STUCK_PROCESSING'
          END AS reason,
          latest.updated_at AS since
        FROM latest_files latest
        JOIN assets asset ON asset.id = latest.asset_id
        WHERE latest.status = ${AssetFileStatus.FAILED}
          OR (
            latest.status = ${AssetFileStatus.PROCESSING}
            AND latest.updated_at < now() - (${timeoutMinutes} * interval '1 minute')
          )
      ),
      page AS (
        SELECT *
        FROM candidates
        ORDER BY since ASC
        LIMIT ${ATTENTION_LIST_LIMIT}
      )
      SELECT
        (SELECT count(*) FROM candidates)::bigint AS total,
        COALESCE((SELECT json_agg(to_jsonb(page)) FROM page), '[]'::json) AS items
    `;
    if (!row) {
      throw new Error('Problem assets query returned no result');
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
