/**
 * Runs school queries with the resolved school scope included in the database filter.
 */
import { Injectable } from '@nestjs/common';
import { Prisma, SchoolStatus } from '../generated/prisma/client.js';
import type { School } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { paginatedSearch } from '../common/repositories/paginated-search.js';
import type { CreateSchoolDto } from './dto/create-school.dto.js';
import type { UpdateSchoolDto } from './dto/update-school.dto.js';

const PURGE_STATEMENT_TIMEOUT_MS = 10 * 60_000;
// Lets PostgreSQL's statement timeout fire first, so a slow purge surfaces as 57014 (503).
const PURGE_TRANSACTION_MARGIN_MS = 5_000;

/**
 * Builds a scope predicate for the school row itself, whose tenant key is its ID.
 * The repository combines this with a target ID using AND to preserve both conditions.
 */
function selfScopeFilter(scope: string | undefined): Prisma.SchoolWhereInput {
  return scope === undefined ? {} : { id: scope };
}

@Injectable()
export class SchoolsRepository {
  /** Injects Prisma for school queries and writes. */
  constructor(private readonly prisma: PrismaService) {}

  /** Checks whether the connected database role can execute purge_school. */
  async canExecutePurge(): Promise<boolean> {
    const rows = await this.prisma.$queryRaw<Array<{ allowed: boolean }>>(Prisma.sql`
      SELECT has_function_privilege(
        current_user,
        'public.purge_school(uuid)',
        'EXECUTE'
      ) AS allowed
    `);
    return rows[0]?.allowed === true;
  }

  /** Inserts the validated school fields; duplicate codes propagate for SchoolsService translation. */
  create(data: CreateSchoolDto) {
    return this.prisma.school.create({ data });
  }

  /** Returns only the school code for cross-module ID validation, or null if the school is missing. */
  findCodeById(schoolId: string): Promise<{ code: string } | null> {
    return this.prisma.school.findUnique({
      where: { id: schoolId },
      select: { code: true },
    });
  }

  /**
   * Returns a page and matching total within scope, filtered by status and/or name/code search.
   * Name then ID ordering keeps page boundaries stable when names match.
   */
  findMany(
    scope: string | undefined,
    query: { page: number; limit: number; q?: string; status?: SchoolStatus },
  ): Promise<{ items: School[]; total: number }> {
    const where: Prisma.SchoolWhereInput = {
      ...selfScopeFilter(scope),
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.q === undefined
        ? {}
        : {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' } },
              { code: { contains: query.q, mode: 'insensitive' } },
            ],
          }),
    };
    const orderBy = [
      { name: 'asc' },
      { id: 'asc' },
    ] satisfies Prisma.SchoolOrderByWithRelationInput[];
    return paginatedSearch({
      where,
      orderBy,
      page: query.page,
      limit: query.limit,
      findMany: (args) => this.prisma.school.findMany(args),
      count: (filter) => this.prisma.school.count({ where: filter }),
    });
  }

  /** Finds the requested school inside scope; a foreign or missing ID returns null. */
  findById(id: string, scope: string | undefined) {
    return this.prisma.school.findFirst({
      where: { AND: [{ id }, selfScopeFilter(scope)] },
    });
  }

  /**
   * Applies the patch only to the matching ID and scope, then returns the updated row.
   * Returns null when nothing matched, without first loading a foreign row.
   */
  async update(
    id: string,
    scope: string | undefined,
    data: UpdateSchoolDto | { status: SchoolStatus },
  ): Promise<School | null> {
    const result = await this.prisma.school.updateMany({
      where: { AND: [{ id }, selfScopeFilter(scope)] },
      data,
    });
    return result.count === 0 ? null : this.findById(id, scope);
  }

  /**
   * Calls the database purge function for a locked, validated school.
   * The purge is one statement, so it gets its own transaction-local timeout instead of the
   * request-wide 15 s one; a school with years of data needs minutes, not seconds.
   */
  async purge(id: string): Promise<Record<string, number>> {
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL statement_timeout = ${PURGE_STATEMENT_TIMEOUT_MS}`);
        const rows = await tx.$queryRaw<Array<{ counts: Record<string, number> }>>(Prisma.sql`
          SELECT purge_school(${id}::uuid) AS counts
        `);
        return rows[0]?.counts ?? {};
      },
      { timeout: PURGE_STATEMENT_TIMEOUT_MS + PURGE_TRANSACTION_MARGIN_MS },
    );
  }

  /** Locks and deletes an unused school, including its setup-only class sections. */
  delete(id: string): Promise<{ id: string; blockers: string[] } | null> {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT "id" FROM "schools" WHERE "id" = ${id}::uuid FOR UPDATE
      `);
      if (locked.length === 0) {
        return null;
      }

      const [users, subscriptions, deliveries] = await Promise.all([
        tx.user.count({ where: { schoolId: id } }),
        tx.subscription.count({ where: { schoolId: id } }),
        tx.delivery.count({ where: { schoolId: id } }),
      ]);
      const blockers = [
        ...(users > 0 ? ['users'] : []),
        ...(subscriptions > 0 ? ['subscriptions'] : []),
        ...(deliveries > 0 ? ['deliveries'] : []),
      ];
      if (blockers.length > 0) {
        return { id, blockers };
      }

      await tx.classSection.deleteMany({ where: { schoolId: id } });
      await tx.school.delete({ where: { id }, select: { id: true } });
      return { id, blockers: [] };
    });
  }
}
