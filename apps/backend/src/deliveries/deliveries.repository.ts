import { Injectable } from '@nestjs/common';
import {
  ContentStatus,
  DeliveryStatus,
  EnrollmentStatus,
  Prisma,
  UserStatus,
} from '../generated/prisma/client.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { schoolFilter } from '../access/school-scope.js';
import {
  activeDeliveryAssignment,
  deliveryVisibility,
  hasActiveDeliveryAssignment,
} from '../access/delivery-visibility.js';
import { paginatedSearch } from '../common/repositories/paginated-search.js';
import { searchAny, textMatch } from '../common/query/text-search.js';
import { toOrderBy, type SortOption } from '../common/query/sort.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateDeliveryDto } from './dto/create-delivery.dto.js';
import type { DeliveryListQueryDto, DeliverySortKey } from './dto/delivery-list-query.dto.js';

const DELIVERY_SORTS: Record<
  DeliverySortKey,
  SortOption<Prisma.DeliveryOrderByWithRelationInput>
> = {
  created: { defaultOrder: 'desc', orderBy: (order) => ({ createdAt: order }) },
  course: { defaultOrder: 'asc', orderBy: (order) => ({ course: { title: order } }) },
  label: { defaultOrder: 'asc', orderBy: (order) => ({ label: order }) },
  year: { defaultOrder: 'desc', orderBy: (order) => ({ academicYear: order }) },
};

const DELIVERY_SELECT = {
  id: true,
  schoolId: true,
  courseId: true,
  label: true,
  academicYear: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  school: { select: { name: true } },
  course: { select: { id: true, title: true, thumbnailKey: true } },
  // Same rule as the dashboard's NO_TEACHER alert: assigned now, with an account that can sign in.
  teachers: {
    where: { ...activeDeliveryAssignment, teacher: { user: { status: UserStatus.ACTIVE } } },
    orderBy: [{ assignedAt: 'asc' }, { id: 'asc' }],
    select: { teacher: { select: { user: { select: { id: true, name: true } } } } },
  },
} satisfies Prisma.DeliverySelect;

export type DeliveryRecord = Prisma.DeliveryGetPayload<{ select: typeof DELIVERY_SELECT }>;

/**
 * Owns delivery persistence and applies school/teacher filters directly in Prisma queries.
 * Database triggers enforce subscription and capacity rules on writes.
 */
@Injectable()
export class DeliveriesRepository {
  constructor(private readonly prisma: PrismaService) {}

  // -------------------- Course lookups --------------------
  /**
   * Loads the course fields used to tell a missing course (404) from an inactive one on create.
   * @param courseId Course UUID.
   * @returns The course summary, or null when it does not exist.
   */
  findCourse(
    courseId: string,
  ): Promise<{ id: string; title: string; status: ContentStatus } | null> {
    return this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, title: true, status: true },
    });
  }

  // -------------------- Reads --------------------
  /**
   * Finds a paginated, school-scoped delivery list limited to deliveries the actor may see.
   * @param scope Resolved school UUID, or undefined for platform-wide access.
   * @param actor Authenticated actor used to apply teacher visibility.
   * @param query Delivery filters and pagination.
   * @returns The matching delivery page and total count.
   */
  findMany(
    scope: string | undefined,
    actor: AuthContext,
    query: DeliveryListQueryDto,
  ): Promise<{ items: DeliveryRecord[]; total: number }> {
    // AND, not spread: the teacher filter and teacher visibility both use the `teachers` key,
    // so a spread would let the filter replace the visibility rule.
    const where: Prisma.DeliveryWhereInput = {
      AND: [
        schoolFilter(scope),
        deliveryVisibility(actor),
        query.courseId === undefined ? {} : { courseId: query.courseId },
        query.academicYear === undefined ? {} : { academicYear: query.academicYear },
        query.status === undefined ? {} : { status: query.status },
        query.teacherId === undefined ? {} : hasActiveDeliveryAssignment(query.teacherId),
        query.q
          ? {
              OR: [
                { label: textMatch(query.q) },
                { academicYear: textMatch(query.q) },
                { course: searchAny(['title'], query.q) },
                { school: searchAny(['name', 'code'], query.q) },
              ],
            }
          : {},
      ],
    };
    return paginatedSearch({
      where,
      orderBy: toOrderBy(DELIVERY_SORTS, query.sort, query.order),
      page: query.page,
      limit: query.limit,
      findMany: (args) => this.prisma.delivery.findMany({ ...args, select: DELIVERY_SELECT }),
      count: (filter) => this.prisma.delivery.count({ where: filter }),
    });
  }

  /**
   * Finds one delivery under school scope and optional actor visibility.
   * @param id Delivery UUID.
   * @param scope Resolved school UUID, or undefined for platform-wide access.
   * @param visibility Predicate from deliveryVisibility(actor); required so no caller skips teacher scoping.
   * @returns The delivery, or null when missing, out of scope, or not visible.
   */
  findById(
    id: string,
    scope: string | undefined,
    visibility: Prisma.DeliveryWhereInput,
  ): Promise<DeliveryRecord | null> {
    return this.prisma.delivery.findFirst({
      where: { id, ...schoolFilter(scope), ...visibility },
      select: DELIVERY_SELECT,
    });
  }

  /**
   * Counts ACTIVE enrollments per delivery; deliveries without any are absent from the map.
   * Not a nested `_count`: Prisma would aggregate the whole enrollments table per call.
   * @param deliveryIds Deliveries already loaded under the caller's scope.
   */
  async countActiveEnrollments(deliveryIds: string[]): Promise<Map<string, number>> {
    const groups = await this.prisma.deliveryEnrollment.groupBy({
      by: ['deliveryId'],
      where: { deliveryId: { in: deliveryIds }, status: EnrollmentStatus.ACTIVE },
      _count: { _all: true },
    });
    return new Map(groups.map((group) => [group.deliveryId, group._count._all]));
  }

  // -------------------- Writes --------------------
  /**
   * Counts ACTIVE deliveries for a school-course pair.
   * @param schoolId School UUID.
   * @param courseId Course UUID.
   * @returns The number of active deliveries.
   */
  countActiveDeliveries(schoolId: string, courseId: string): Promise<number> {
    return this.prisma.delivery.count({
      where: {
        schoolId,
        courseId,
        status: DeliveryStatus.ACTIVE,
      },
    });
  }

  /**
   * Creates a delivery using the resolved school ID and request's course, label, and year.
   * Database triggers enforce subscription access, capacity, and uniqueness constraints.
   * @param data Delivery fields supplied by the caller.
   * @param schoolId Resolved school UUID.
   * @returns The created delivery record.
   */
  create(data: CreateDeliveryDto, schoolId: string): Promise<DeliveryRecord> {
    return this.prisma.delivery.create({
      data: {
        schoolId,
        courseId: data.courseId,
        label: data.label,
        academicYear: data.academicYear,
      },
      select: DELIVERY_SELECT,
    });
  }

  /**
   * Updates a delivery label under school scope and actor visibility, then reloads the updated record.
   * @param id Delivery UUID.
   * @param scope Resolved school UUID, or undefined for platform-wide access.
   * @param visibility Predicate from deliveryVisibility(actor).
   * @param label New label.
   * @returns The updated delivery, or null when missing, out of scope, or not visible.
   */
  async updateLabel(
    id: string,
    scope: string | undefined,
    visibility: Prisma.DeliveryWhereInput,
    label: string,
  ): Promise<DeliveryRecord | null> {
    const result = await this.prisma.delivery.updateMany({
      where: { id, ...schoolFilter(scope), ...visibility },
      data: { label },
    });
    return result.count === 0 ? null : this.reloadAfterWrite(id);
  }

  /**
   * Updates delivery status under school scope and reloads the updated record.
   * Database triggers enforce activation rules if the subscription changes between service checks and this write.
   * @param id Delivery UUID.
   * @param scope Resolved school UUID, or undefined for platform-wide access.
   * @param status Target status.
   * @returns The updated delivery, or null when missing or out of scope.
   */
  async updateStatus(
    id: string,
    scope: string | undefined,
    status: DeliveryStatus,
  ): Promise<DeliveryRecord | null> {
    const result = await this.prisma.delivery.updateMany({
      where: { id, ...schoolFilter(scope) },
      data: { status },
    });
    return result.count === 0 ? null : this.reloadAfterWrite(id);
  }

  /** Reloads by primary key; only for rows the same call just matched under school scope. */
  private reloadAfterWrite(id: string): Promise<DeliveryRecord | null> {
    return this.prisma.delivery.findUnique({ where: { id }, select: DELIVERY_SELECT });
  }

  /**
   * Locks and deletes an unused delivery, plus its teacher stints and lesson releases.
   * Counts identify friendly blockers; RESTRICT FKs remain the concurrency backstop.
   */
  delete(
    id: string,
    scope: string | undefined,
  ): Promise<{ id: string; enrollments: number; assignments: number } | null> {
    return this.prisma.$transaction(async (tx) => {
      const scopeRows =
        scope === undefined
          ? await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
              SELECT "id" FROM "deliveries" WHERE "id" = ${id}::uuid FOR UPDATE
            `)
          : await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
              SELECT "id" FROM "deliveries"
              WHERE "id" = ${id}::uuid AND "school_id" = ${scope}::uuid
              FOR UPDATE
            `);
      if (scopeRows.length === 0) {
        return null;
      }

      const enrollments = await tx.deliveryEnrollment.count({ where: { deliveryId: id } });
      const assignments = await tx.assignment.count({ where: { deliveryId: id } });
      if (enrollments > 0 || assignments > 0) {
        return { id, enrollments, assignments };
      }

      await tx.deliveryTeacher.deleteMany({ where: { deliveryId: id } });
      await tx.deliveryLessonRelease.deleteMany({ where: { deliveryId: id } });
      await tx.deliveryLessonTeaching.deleteMany({ where: { deliveryId: id } });
      await tx.delivery.delete({ where: { id }, select: { id: true } });
      return { id, enrollments: 0, assignments: 0 };
    });
  }
}
