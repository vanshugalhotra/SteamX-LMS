import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';

/**
 * Provides the database-date subscription checks shared by delivery workflows and course access.
 * School identity must come from an authenticated actor or a loaded resource.
 */
@Injectable()
export class CourseAccessService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Checks whether a subscription for this school-course pair covers the database business date.
   * @param schoolId School that owns the access.
   * @param courseId Course to check.
   * @throws ForbiddenException when no current term exists.
   */
  async assertSubscriptionActive(schoolId: string, courseId: string): Promise<void> {
    const [result] = await this.prisma.$queryRaw<{ has_access: boolean }[]>`
      SELECT has_course_access(${schoolId}::uuid, ${courseId}::uuid, business_today()) AS has_access
    `;
    if (!result?.has_access) {
      throw new ForbiddenException(API_ERROR.SUBSCRIPTION_EXPIRED);
    }
  }

  /**
   * Reads the cap from a term covering the database business date.
   * @param schoolId School that owns the access.
   * @param courseId Course to check.
   * @returns The current cap, or null when no term covers the business date.
   */
  async getCurrentDeliveryLimit(schoolId: string, courseId: string): Promise<number | null> {
    const [row] = await this.prisma.$queryRaw<{ max_deliveries: number }[]>`
      SELECT max_deliveries
      FROM subscriptions
      WHERE school_id = ${schoolId}::uuid
        AND course_id = ${courseId}::uuid
        AND start_date <= business_today()
        AND business_today() <= end_date
    `;
    return row?.max_deliveries ?? null;
  }

  /**
   * Reads current subscription state for unique school-course pairs in one query.
   * @param pairs School-course pairs to check.
   * @returns One current-state result per unique pair.
   */
  async getSubscriptionActivity(
    pairs: { schoolId: string; courseId: string }[],
  ): Promise<{ schoolId: string; courseId: string; active: boolean }[]> {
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
      { schoolId: string; courseId: string; active: boolean }[]
    >(Prisma.sql`
      WITH page_pairs(school_id, course_id) AS (VALUES ${values})
      SELECT p.school_id::text AS "schoolId",
        p.course_id::text AS "courseId",
        has_course_access(p.school_id, p.course_id, business_today()) AS active
      FROM page_pairs p
    `);
  }
}
