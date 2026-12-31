import { Injectable } from '@nestjs/common';
import { EnrollmentStatus, Prisma } from '../../generated/prisma/client.js';
import { paginatedSearch } from '../../common/repositories/paginated-search.js';
import { searchAny } from '../../common/query/text-search.js';
import { toOrderBy, type SortOption } from '../../common/query/sort.js';
import { enrollableStudentSelect } from '../../access/user-visibility.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  DeliveryEnrollmentListQueryDto,
  EnrollmentSortKey,
} from './dto/delivery-enrollment-list-query.dto.js';
import type { EnrollableStudentQueryDto } from './dto/enrollable-student-query.dto.js';

const ENROLLMENT_SELECT = {
  id: true,
  studentId: true,
  status: true,
  enrolledAt: true,
  endedAt: true,
  student: {
    select: {
      user: { select: { name: true, steamxId: true } },
      classSection: { select: { id: true, className: true, sectionName: true } },
    },
  },
  enrolledBy: { select: { id: true, name: true } },
  endedBy: { select: { id: true, name: true } },
} satisfies Prisma.DeliveryEnrollmentSelect;

export type DeliveryEnrollmentRecord = Prisma.DeliveryEnrollmentGetPayload<{
  select: typeof ENROLLMENT_SELECT;
}>;

/** The shared picker fields plus the student's enrollment row in this delivery, if one exists. */
function enrollableSelect(deliveryId: string) {
  return {
    ...enrollableStudentSelect,
    studentProfile: {
      select: {
        ...enrollableStudentSelect.studentProfile.select,
        enrollments: { where: { deliveryId }, select: { status: true } },
      },
    },
  } satisfies Prisma.UserSelect;
}

export type EnrollableStudentRecord = Prisma.UserGetPayload<{
  select: ReturnType<typeof enrollableSelect>;
}>;

const ENROLLMENT_SORTS: Record<
  EnrollmentSortKey,
  SortOption<Prisma.DeliveryEnrollmentOrderByWithRelationInput>
> = {
  name: { defaultOrder: 'asc', orderBy: (order) => ({ student: { user: { name: order } } }) },
  enrolled: { defaultOrder: 'desc', orderBy: (order) => ({ enrolledAt: order }) },
};

/** Stores enrollment reads and writes for delivery enrollment workflows. */
@Injectable()
export class DeliveryEnrollmentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Runs enrollment reads and writes using one transaction-scoped Prisma client.
   * @param operation Work to execute with the transaction-scoped Prisma client.
   * @returns The operation result.
   */
  transaction<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(operation);
  }

  // -------------------- Student lookups --------------------
  /**
   * Loads requested student profiles in the delivery's school, excluding all other schools.
   * @param tx Current transaction.
   * @param schoolId School that owns the delivery.
   * @param studentIds Requested student IDs.
   * @returns Each matching profile and account status.
   */
  findStudents(tx: Prisma.TransactionClient, schoolId: string, studentIds: string[]) {
    return tx.studentProfile.findMany({
      where: { userId: { in: studentIds }, schoolId },
      select: {
        userId: true,
        user: { select: { status: true, name: true, steamxId: true } },
      },
    });
  }

  /**
   * Lists enrollable students, optionally filtered by class and by name or SteamX ID, leaving out students
   * already ACTIVE in this delivery. REMOVED and COMPLETED enrollments stay pickable so they can be re-enrolled.
   * @param enrollable Scope from enrollableStudents(actor, delivery.schoolId); required.
   * @param deliveryId Delivery the caller is enrolling into.
   * @param query Optional search text and page settings.
   * @returns Picker rows with any earlier enrollment in this delivery, and the matching total.
   */
  findEnrollable(
    enrollable: Prisma.UserWhereInput,
    deliveryId: string,
    query: EnrollableStudentQueryDto,
  ): Promise<{ items: EnrollableStudentRecord[]; total: number }> {
    // AND keeps the scope rule, the class filter and the search OR from overwriting each other.
    const where: Prisma.UserWhereInput = {
      AND: [
        enrollable,
        {
          studentProfile: {
            is: {
              enrollments: { none: { deliveryId, status: EnrollmentStatus.ACTIVE } },
            },
          },
        },
        query.classSectionId === undefined
          ? {}
          : { studentProfile: { is: { classSectionId: query.classSectionId } } },
        searchAny(['name', 'steamxId'], query.q),
      ],
    };
    const orderBy = [
      { name: 'asc' },
      { id: 'asc' },
    ] satisfies Prisma.UserOrderByWithRelationInput[];
    return paginatedSearch({
      where,
      orderBy,
      page: query.page,
      limit: query.limit,
      findMany: (args) =>
        this.prisma.user.findMany({ ...args, select: enrollableSelect(deliveryId) }),
      count: (filter) => this.prisma.user.count({ where: filter }),
    });
  }

  // -------------------- Enrollment reads --------------------
  /**
   * Loads existing enrollment rows for requested students in one query.
   * @param tx Current transaction.
   * @param deliveryId Delivery ID.
   * @param schoolId School that owns the delivery.
   * @param studentIds Student IDs to look up.
   * @returns Each existing student's enrollment status.
   */
  findExisting(
    tx: Prisma.TransactionClient,
    deliveryId: string,
    schoolId: string,
    studentIds: string[],
  ) {
    return tx.deliveryEnrollment.findMany({
      where: { deliveryId, schoolId, studentId: { in: studentIds } },
      select: { studentId: true, status: true },
    });
  }

  /**
   * Returns a paginated list of enrollments in the requested order.
   * @param deliveryId Delivery ID.
   * @param schoolId School that owns the delivery.
   * @param query Status, class and search filters, sort and page settings.
   * @returns Enrollment items and the matching total.
   */
  findMany(
    deliveryId: string,
    schoolId: string,
    query: DeliveryEnrollmentListQueryDto,
  ): Promise<{ items: DeliveryEnrollmentRecord[]; total: number }> {
    // AND, not spread: the class filter and the search both go through `student`.
    const where: Prisma.DeliveryEnrollmentWhereInput = {
      AND: [
        { deliveryId, schoolId },
        query.status === undefined ? {} : { status: query.status },
        query.classSectionId === undefined
          ? {}
          : { student: { classSectionId: query.classSectionId } },
        query.q ? { student: { user: searchAny(['name', 'steamxId'], query.q) } } : {},
      ],
    };
    return paginatedSearch({
      where,
      orderBy: toOrderBy(ENROLLMENT_SORTS, query.sort, query.order),
      page: query.page,
      limit: query.limit,
      findMany: (args) =>
        this.prisma.deliveryEnrollment.findMany({ ...args, select: ENROLLMENT_SELECT }),
      count: (filter) => this.prisma.deliveryEnrollment.count({ where: filter }),
    });
  }

  /**
   * Finds an enrollment after the conditional removal update affects no rows.
   * @param deliveryId Delivery ID.
   * @param schoolId School that owns the delivery.
   * @param studentId Student ID.
   * @returns Current status, or null when no enrollment exists.
   */
  findOne(deliveryId: string, schoolId: string, studentId: string) {
    return this.prisma.deliveryEnrollment.findFirst({
      where: { deliveryId, schoolId, studentId },
      select: { status: true },
    });
  }

  // -------------------- Enrollment writes --------------------
  /**
   * Creates enrollment rows and safely skips rows inserted by a concurrent request.
   * @param tx Current transaction.
   * @param deliveryId Delivery ID.
   * @param schoolId School that owns the delivery.
   * @param studentIds Student IDs to enroll.
   * @param enrolledById Acting user ID.
   * @returns The number of rows created.
   */
  createMany(
    tx: Prisma.TransactionClient,
    deliveryId: string,
    schoolId: string,
    studentIds: string[],
    enrolledById: string,
  ): Promise<{ count: number }> {
    return tx.deliveryEnrollment.createMany({
      data: studentIds.map((studentId) => ({
        deliveryId,
        schoolId,
        studentId,
        enrolledById,
      })),
      skipDuplicates: true,
    });
  }

  /**
   * Reactivates removed or completed rows without changing their IDs, refreshing enrollment metadata.
   * @param tx Current transaction.
   * @param deliveryId Delivery ID.
   * @param schoolId School that owns the delivery.
   * @param studentIds Student IDs to reactivate.
   * @param enrolledById Acting user ID.
   * @returns The number of rows reactivated.
   */
  reactivateMany(
    tx: Prisma.TransactionClient,
    deliveryId: string,
    schoolId: string,
    studentIds: string[],
    enrolledById: string,
  ): Promise<{ count: number }> {
    return tx.deliveryEnrollment.updateMany({
      where: {
        deliveryId,
        schoolId,
        studentId: { in: studentIds },
        status: { in: [EnrollmentStatus.REMOVED, EnrollmentStatus.COMPLETED] },
      },
      data: {
        status: EnrollmentStatus.ACTIVE,
        enrolledAt: new Date(),
        enrolledById,
        endedAt: null,
        endedById: null,
      },
    });
  }

  /**
   * Removes an active enrollment in one conditional update.
   * @param deliveryId Delivery ID.
   * @param schoolId School that owns the delivery.
   * @param studentId Student ID.
   * @param endedById Acting user ID.
   * @returns The removed student's name, or an empty array when no active enrollment exists.
   */
  removeActive(deliveryId: string, schoolId: string, studentId: string, endedById: string) {
    return this.prisma.deliveryEnrollment.updateManyAndReturn({
      where: {
        deliveryId,
        schoolId,
        studentId,
        status: EnrollmentStatus.ACTIVE,
      },
      data: {
        status: EnrollmentStatus.REMOVED,
        endedAt: new Date(),
        endedById,
      },
      select: { student: { select: { user: { select: { name: true, steamxId: true } } } } },
    });
  }
}
