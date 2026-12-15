/**
 * Answers "is this course usable by this school today?" against the database business date.
 * School identity must come from an authenticated actor or a loaded resource; this service has no actor.
 */
import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { courseAccessSql, subscriptionStatusSql, SubscriptionStatus } from './subscription-term.js';

@Injectable()
export class CourseEntitlementService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Reads the business date (YYYY-MM-DD) from the database clock, the date every entitlement rule runs on.
   * @throws Error when the database returns no date.
   */
  async businessToday(): Promise<string> {
    const [row] = await this.prisma.$queryRaw<{ today: string }[]>`
      SELECT business_today()::text AS today
    `;
    if (!row) {
      throw new Error('business_today() did not return a date');
    }
    return row.today;
  }

  /**
   * Checks whether a subscription for this school-course pair covers the database business date.
   * @param schoolId School that owns the access.
   * @param courseId Course to check.
   * @throws ForbiddenException SUBSCRIPTION_EXPIRED when no current term exists.
   */
  async assertCourseAccessible(schoolId: string, courseId: string): Promise<void> {
    if (!(await this.isCourseAccessible(schoolId, courseId))) {
      throw new ForbiddenException(API_ERROR.SUBSCRIPTION_EXPIRED);
    }
  }

  /** Whether a subscription for this school-course pair covers the database business date. */
  async isCourseAccessible(schoolId: string, courseId: string): Promise<boolean> {
    const [result] = await this.prisma.$queryRaw<{ has_access: boolean }[]>`
      SELECT ${courseAccessSql('pair')} AS has_access
      FROM (SELECT ${schoolId}::uuid AS school_id, ${courseId}::uuid AS course_id) pair
    `;
    return result?.has_access === true;
  }

  /**
   * Reads the cap from a term covering the database business date.
   * @param schoolId School that owns the access.
   * @param courseId Course to check.
   * @returns The current cap, or null when no term covers the business date.
   */
  async getCurrentDeliveryLimit(schoolId: string, courseId: string): Promise<number | null> {
    const [row] = await this.prisma.$queryRaw<{ max_deliveries: number }[]>`
      SELECT s.max_deliveries
      FROM subscriptions s
      WHERE s.school_id = ${schoolId}::uuid
        AND s.course_id = ${courseId}::uuid
        AND ${subscriptionStatusSql('s', SubscriptionStatus.ACTIVE)}
    `;
    return row?.max_deliveries ?? null;
  }

  /**
   * Reads course accessibility for unique school-course pairs in one query.
   * @param pairs School-course pairs to check.
   * @returns One result per unique pair.
   */
  async getCourseAccessibility(
    pairs: { schoolId: string; courseId: string }[],
  ): Promise<{ schoolId: string; courseId: string; accessible: boolean }[]> {
    const uniquePairs = [
      ...new Map(pairs.map((pair) => [`${pair.schoolId}:${pair.courseId}`, pair])).values(),
    ];
    if (uniquePairs.length === 0) {
      return [];
    }

    const values = Prisma.join(
      uniquePairs.map(
        ({ schoolId, courseId }) => Prisma.sql`(${schoolId}::uuid, ${courseId}::uuid)`,
      ),
    );
    return this.prisma.$queryRaw<
      { schoolId: string; courseId: string; accessible: boolean }[]
    >(Prisma.sql`
      WITH page_pairs(school_id, course_id) AS (VALUES ${values})
      SELECT p.school_id::text AS "schoolId",
        p.course_id::text AS "courseId",
        ${courseAccessSql('p')} AS accessible
      FROM page_pairs p
    `);
  }
}
