import { Injectable } from '@nestjs/common';
import { EnrollmentStatus, Prisma } from '../../generated/prisma/client.js';
import { paginatedSearch } from '../../common/repositories/paginated-search.js';
import { enrollableStudentSelect } from '../../access/user-visibility.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { DeliveryEnrollmentListQueryDto } from './dto/delivery-enrollment-list-query.dto.js';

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

export type EnrollableStudentRecord = Prisma.UserGetPayload<{
  select: typeof enrollableStudentSelect;
}>;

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
        user: { select: { status: true } },
      },
    });
  }

  /**
   * Lists enrollable students, optionally filtered by name or SteamX ID, leaving out students
   * already ACTIVE in this delivery. REMOVED and COMPLETED enrollments stay pickable so they can be re-enrolled.
   * @param enrollable Scope from enrollableStudents(actor, delivery.schoolId); required.
   * @param deliveryId Delivery the caller is enrolling into.
   * @param query Optional search text and page settings.
   * @returns Picker rows (enrollableStudentSelect only) and the matching total.
   */
  findEnrollable(
    enrollable: Prisma.UserWhereInput,
    deliveryId: string,
    query: { search?: string; page: number; limit: number },
  ): Promise<{ items: EnrollableStudentRecord[]; total: number }> {
    // AND keeps the scope rule and the search OR from overwriting each other.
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
        query.search === undefined
          ? {}
          : {
              OR: [
                { name: { contains: query.search, mode: 'insensitive' } },
                { steamxId: { contains: query.search, mode: 'insensitive' } },
              ],
            },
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
      findMany: (args) => this.prisma.user.findMany({ ...args, select: enrollableStudentSelect }),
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
   * Returns a paginated list of enrollments in newest-first order.
   * @param deliveryId Delivery ID.
   * @param schoolId School that owns the delivery.
   * @param status Optional enrollment status filter; omitted includes every status.
   * @param pagination Requested page and limit.
   * @returns Enrollment items and the matching total.
   */
  findMany(
    deliveryId: string,
    schoolId: string,
    status: EnrollmentStatus | undefined,
    pagination: DeliveryEnrollmentListQueryDto,
  ): Promise<{ items: DeliveryEnrollmentRecord[]; total: number }> {
    const where: Prisma.DeliveryEnrollmentWhereInput = {
      deliveryId,
      schoolId,
      ...(status === undefined ? {} : { status }),
    };
    const orderBy = [
      { enrolledAt: 'desc' },
      { id: 'desc' },
    ] satisfies Prisma.DeliveryEnrollmentOrderByWithRelationInput[];
    return paginatedSearch({
      where,
      orderBy,
      page: pagination.page,
      limit: pagination.limit,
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
   * @returns Updated row IDs, or an empty array when no active enrollment exists.
   */
  removeActive(
    deliveryId: string,
    schoolId: string,
    studentId: string,
    endedById: string,
  ): Promise<{ id: string }[]> {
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
      select: { id: true },
    });
  }
}
