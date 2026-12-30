import { Injectable } from '@nestjs/common';
import { ContentStatus, Prisma, SchoolStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { paginatedSearch } from '../common/repositories/paginated-search.js';
import { searchAny } from '../common/query/text-search.js';
import { toOrderBy, type SortOption } from '../common/query/sort.js';
import { courseBlocker, schoolBlocker } from '../entitlement/account-rules.js';
import { subscriptionStatusWhere } from '../entitlement/subscription-term.js';
import { activeDeliverySql } from '../entitlement/status-rules.js';
import type { CreateSubscriptionDto } from './dto/create-subscription.dto.js';
import type {
  SubscriptionListQueryDto,
  SubscriptionSortKey,
} from './dto/subscription-list-query.dto.js';
import type { UpdateSubscriptionDto } from './dto/update-subscription.dto.js';

const SUBSCRIPTION_SELECT = {
  id: true,
  schoolId: true,
  courseId: true,
  startDate: true,
  endDate: true,
  maxDeliveries: true,
  createdAt: true,
  school: { select: { name: true } },
  course: { select: { title: true, thumbnailKey: true } },
} satisfies Prisma.SubscriptionSelect;

export type SubscriptionRecord = Prisma.SubscriptionGetPayload<{
  select: typeof SUBSCRIPTION_SELECT;
}>;

export type SubscriptionSummary = {
  schoolId: string;
  courseId: string;
  activeDeliveries: number;
};

export type NextTerm = { startDate: string; endDate: string };

export type SubscriptionEligibilityError =
  | { schoolNotFound: true }
  | { schoolInactive: true }
  | { courseNotFound: true }
  | { courseNotActive: true };

const SUBSCRIPTION_SORTS: Record<
  SubscriptionSortKey,
  SortOption<Prisma.SubscriptionOrderByWithRelationInput>
> = {
  start: { defaultOrder: 'desc', orderBy: (order) => ({ startDate: order }) },
  end: { defaultOrder: 'asc', orderBy: (order) => ({ endDate: order }) },
  school: { defaultOrder: 'asc', orderBy: (order) => ({ school: { name: order } }) },
  course: { defaultOrder: 'asc', orderBy: (order) => ({ course: { title: order } }) },
};

/**
 * Reads and writes subscription rows, including transaction-scoped eligibility checks and
 * school-course summary queries used to build API responses.
 */
@Injectable()
export class SubscriptionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  // -------------------- Reads --------------------
  /**
   * Lists terms matching the requested date-derived status, filters and search.
   * @param query Filters and page settings.
   * @param today Database business date used to select date-derived status.
   * @returns The matching page and total count.
   */
  findMany(
    query: SubscriptionListQueryDto,
    today: string,
  ): Promise<{ items: SubscriptionRecord[]; total: number }> {
    // AND, not spread: the status filter and the end-date range both constrain endDate.
    const where: Prisma.SubscriptionWhereInput = {
      AND: [
        query.schoolId === undefined ? {} : { schoolId: query.schoolId },
        query.courseId === undefined ? {} : { courseId: query.courseId },
        query.status === undefined ? {} : subscriptionStatusWhere(query.status, today),
        endDateRange(query.endFrom, query.endTo),
        query.q
          ? {
              OR: [
                { school: searchAny(['name', 'code'], query.q) },
                { course: searchAny(['title'], query.q) },
              ],
            }
          : {},
      ],
    };

    return paginatedSearch({
      where,
      orderBy: toOrderBy(SUBSCRIPTION_SORTS, query.sort, query.order),
      page: query.page,
      limit: query.limit,
      findMany: (args) =>
        this.prisma.subscription.findMany({
          ...args,
          select: SUBSCRIPTION_SELECT,
        }),
      count: (filter) => this.prisma.subscription.count({ where: filter }),
    });
  }

  /** Loads one subscription term by ID. */
  findById(id: string): Promise<SubscriptionRecord | null> {
    return this.prisma.subscription.findUnique({
      where: { id },
      select: SUBSCRIPTION_SELECT,
    });
  }

  // -------------------- Writes --------------------
  /**
   * Checks school and course eligibility under row locks, then creates the term atomically.
   * @param data School-course term details.
   * @returns The created term or a typed eligibility failure.
   */
  create(data: CreateSubscriptionDto): Promise<SubscriptionRecord | SubscriptionEligibilityError> {
    return this.prisma.$transaction(async (tx) => {
      const eligibility = await this.checkGrantEligibility(tx, data.schoolId, data.courseId);
      if (eligibility) {
        return eligibility;
      }

      const subscription = await tx.subscription.create({
        data: {
          schoolId: data.schoolId,
          courseId: data.courseId,
          startDate: dateValue(data.startDate),
          endDate: dateValue(data.endDate),
          maxDeliveries: data.maxDeliveries,
        },
        select: { id: true },
      });
      return tx.subscription.findUniqueOrThrow({
        where: { id: subscription.id },
        select: SUBSCRIPTION_SELECT,
      });
    });
  }

  /**
   * Updates a term in one transaction. Moving the end date later
   * extends access, so it rechecks grant eligibility like create and renew; moving it earlier does not.
   * @param id Subscription ID.
   * @param data End date and/or delivery cap changes.
   * @returns The updated term, or a missing or eligibility failure.
   */
  update(
    id: string,
    data: UpdateSubscriptionDto,
  ): Promise<{ record: SubscriptionRecord } | { missing: true } | SubscriptionEligibilityError> {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.subscription.findUnique({
        where: { id },
        select: { schoolId: true, courseId: true, endDate: true },
      });
      if (!current) {
        return { missing: true };
      }

      if (data.endDate !== undefined && dateValue(data.endDate) > current.endDate) {
        const eligibility = await this.checkGrantEligibility(
          tx,
          current.schoolId,
          current.courseId,
        );
        if (eligibility) {
          return eligibility;
        }
      }

      // trg_subscriptions_guard_max_deliveries alone enforces the cap; the service maps its error.
      await tx.subscription.update({
        where: { id },
        data: {
          ...(data.endDate === undefined ? {} : { endDate: dateValue(data.endDate) }),
          ...(data.maxDeliveries === undefined ? {} : { maxDeliveries: data.maxDeliveries }),
        },
      });
      const record = await tx.subscription.findUniqueOrThrow({
        where: { id },
        select: SUBSCRIPTION_SELECT,
      });
      return { record };
    });
  }

  /**
   * Applies the service's revoke decision: deletes a term starting today or later, or moves a current
   * term's end date. Each is one statement, so no lock is needed.
   * @param id Subscription ID.
   * @param decision Service-selected revoke operation.
   * @returns False when the term no longer exists.
   */
  async revoke(
    id: string,
    decision: { action: 'DELETE' } | { action: 'END'; endDate: string },
  ): Promise<boolean> {
    if (decision.action === 'DELETE') {
      const { count } = await this.prisma.subscription.deleteMany({ where: { id } });
      return count > 0;
    }
    const { count } = await this.prisma.subscription.updateMany({
      where: { id },
      data: { endDate: dateValue(decision.endDate) },
    });
    return count > 0;
  }

  /**
   * Rechecks school and course eligibility under row locks before creating a renewed term.
   * @param current School-course pair from the source term.
   * @param data New term dates and delivery cap.
   * @returns The created term or a typed eligibility failure.
   */
  async renew(
    current: { schoolId: string; courseId: string },
    data: { startDate: string; endDate: string; maxDeliveries: number },
  ): Promise<SubscriptionRecord | SubscriptionEligibilityError> {
    return this.prisma.$transaction(async (tx) => {
      const eligibility = await this.checkGrantEligibility(tx, current.schoolId, current.courseId);
      if (eligibility) {
        return eligibility;
      }

      const created = await tx.subscription.create({
        data: {
          schoolId: current.schoolId,
          courseId: current.courseId,
          startDate: dateValue(data.startDate),
          endDate: dateValue(data.endDate),
          maxDeliveries: data.maxDeliveries,
        },
        select: { id: true },
      });
      return tx.subscription.findUniqueOrThrow({
        where: { id: created.id },
        select: SUBSCRIPTION_SELECT,
      });
    });
  }

  /**
   * Serializes grants for the school-course pair, then locks the school and course rows while checking
   * grant eligibility. Every write that can add or extend a term must call this first.
   * @param tx Transaction used for the check.
   * @param schoolId School to validate.
   * @param courseId Course to validate.
   * @returns The first eligibility failure, or null when both records are active.
   */
  private async checkGrantEligibility(
    tx: Prisma.TransactionClient,
    schoolId: string,
    courseId: string,
  ): Promise<SubscriptionEligibilityError | null> {
    // One grant per school-course at a time. Without this, two overlapping inserts each wait on the
    // other's row in the deferred no-overlap check at commit: a deadlock (500) instead of 23P01 (409).
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(hashtextextended(${`subscription:${schoolId}:${courseId}`}, 0))
    `;

    // Keep school and course status stable through the subscription insert in this transaction.
    const [school] = await tx.$queryRaw<{ status: SchoolStatus }[]>`
      SELECT status::text AS status
      FROM schools
      WHERE id = ${schoolId}::uuid
      FOR SHARE
    `;
    if (!school) {
      return { schoolNotFound: true };
    }
    if (schoolBlocker(school.status) !== null) {
      return { schoolInactive: true };
    }

    const [course] = await tx.$queryRaw<{ status: ContentStatus }[]>`
      SELECT status::text AS status
      FROM courses
      WHERE id = ${courseId}::uuid
      FOR SHARE
    `;
    if (!course) {
      return { courseNotFound: true };
    }
    if (courseBlocker(course.status) !== null) {
      return { courseNotActive: true };
    }

    return null;
  }

  /**
   * Loads the active delivery count for each unique pair.
   * @param pairs School-course pairs to summarize.
   * @returns One summary for each unique pair.
   */
  async findDerivedFieldsBySchoolCourse(
    pairs: { schoolId: string; courseId: string }[],
  ): Promise<SubscriptionSummary[]> {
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
    return this.prisma.$queryRaw<SubscriptionSummary[]>(Prisma.sql`
      WITH page_pairs(school_id, course_id) AS (VALUES ${values}),
      delivery_stats AS (
        SELECT d.school_id, d.course_id,
          COUNT(*) FILTER (WHERE ${activeDeliverySql('d')})::int AS active_deliveries
        FROM deliveries d
        JOIN page_pairs p ON p.school_id = d.school_id AND p.course_id = d.course_id
        GROUP BY d.school_id, d.course_id
      )
      SELECT p.school_id::text AS "schoolId",
        p.course_id::text AS "courseId",
        COALESCE(ds.active_deliveries, 0)::int AS "activeDeliveries"
      FROM page_pairs p
      LEFT JOIN delivery_stats ds USING (school_id, course_id)
    `);
  }

  /**
   * Finds the term that follows each given term for the same school and course.
   * @param ids Subscription IDs.
   * @returns Next terms by subscription ID; the latest term of a pair is absent.
   */
  async findNextTerms(ids: string[]): Promise<Map<string, NextTerm>> {
    // Terms of a pair never overlap (exclusion constraint), so the next start is the next term.
    const rows = await this.prisma.$queryRaw<(NextTerm & { id: string })[]>`
      SELECT term.id::text AS "id",
        to_char(term.next_start, 'YYYY-MM-DD') AS "startDate",
        to_char(term.next_end, 'YYYY-MM-DD') AS "endDate"
      FROM (
        SELECT s.id,
          LEAD(s.start_date) OVER pair_terms AS next_start,
          LEAD(s.end_date) OVER pair_terms AS next_end
        FROM subscriptions s
        WHERE (s.school_id, s.course_id) IN (
          SELECT school_id, course_id FROM subscriptions WHERE id = ANY(${ids}::uuid[])
        )
        WINDOW pair_terms AS (PARTITION BY s.school_id, s.course_id ORDER BY s.start_date)
      ) term
      WHERE term.id = ANY(${ids}::uuid[]) AND term.next_start IS NOT NULL
    `;
    return new Map(rows.map(({ id, startDate, endDate }) => [id, { startDate, endDate }]));
  }
}

function endDateRange(from?: string, to?: string): Prisma.SubscriptionWhereInput {
  if (from === undefined && to === undefined) {
    return {};
  }
  return {
    endDate: {
      ...(from === undefined ? {} : { gte: dateValue(from) }),
      ...(to === undefined ? {} : { lte: dateValue(to) }),
    },
  };
}

/** A YYYY-MM-DD request date as the value Prisma writes to a date column. */
function dateValue(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}
