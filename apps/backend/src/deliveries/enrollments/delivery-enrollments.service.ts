import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { EnrollmentStatus, Prisma } from '../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import type { AuthContext } from '../../auth/types/auth-context.js';
import { API_ERROR } from '../../common/errors/api-errors.js';
import { getPrismaReason, isDbGuardViolation } from '../../common/errors/prisma-error.js';
import { paginate } from '../../common/pagination/paginate.js';
import { assigneeBlocker } from '../../entitlement/account-rules.js';
import { DeliveryEntitlementService } from '../../entitlement/delivery-entitlement.service.js';
import { DeliveryAccessService } from '../../access/delivery-access.service.js';
import { enrollableStudents } from '../../access/user-visibility.js';
import { toDeliveryEnrollmentResponse, toEnrollableStudentResponse } from '../deliveries.mapper.js';
import { DeliveryEnrollmentsRepository } from './delivery-enrollments.repository.js';
import type { DeliveryEnrollmentListQueryDto } from './dto/delivery-enrollment-list-query.dto.js';
import { DeliveryEnrollmentListResponseDto } from './dto/delivery-enrollment-response.dto.js';
import type { EnrollmentCountsResponseDto } from './dto/enrollment-counts-response.dto.js';
import type { EnrollableStudentQueryDto } from './dto/enrollable-student-query.dto.js';
import type { EnrollableStudentListResponseDto } from './dto/enrollable-student-response.dto.js';

type EnrollmentResult = {
  counts: EnrollmentCountsResponseDto;
  /** Students who were not active before, for the audit log. `oldStatus` is null for a first enrollment. */
  students: { id: string; name: string; steamxId: string; oldStatus: EnrollmentStatus | null }[];
};

/** Applies access, validation, and enrollment lifecycle rules for delivery students. */
@Injectable()
export class DeliveryEnrollmentsService {
  constructor(
    private readonly deliveryAccess: DeliveryAccessService,
    private readonly enrollments: DeliveryEnrollmentsRepository,
    private readonly deliveryEntitlement: DeliveryEntitlementService,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(DeliveryEnrollmentsService.name);
  }

  // ─────────────────────────────────────────
  // POST /deliveries/:id/enrollments — Enroll students
  // ─────────────────────────────────────────

  /**
   * Validates every requested student before atomically creating or reactivating enrollments.
   * @param actor Authenticated actor.
   * @param deliveryId Delivery to enroll students into.
   * @param studentIds Student IDs; duplicates are processed only once.
   * @returns Counts of new, reactivated, and already-active enrollments.
   * @throws NotFoundException when the delivery or a requested same-school student is missing.
   * @throws ConflictException when the delivery or any requested student is inactive.
   * @throws ForbiddenException when the delivery's course subscription is not current.
   */
  async enroll(
    actor: AuthContext,
    deliveryId: string,
    studentIds: string[],
  ): Promise<EnrollmentCountsResponseDto> {
    const delivery = await this.deliveryAccess.load(actor, deliveryId);
    await this.deliveryEntitlement.assertDeliveryWritable(delivery);
    let result: EnrollmentResult;
    try {
      result = await this.enrollStudents(delivery, [...new Set(studentIds)], actor.userId);
    } catch (error) {
      this.mapEnrollmentWriteError(error);
      throw error;
    }
    const { counts, students } = result;
    this.logEnrollment(actor, delivery.id, delivery.schoolId, counts);
    if (students.length > 0) {
      await this.audit.record(actor, {
        action: 'delivery.students_enrolled',
        target: { id: delivery.id, name: delivery.name },
        schoolId: delivery.schoolId,
        details: { students },
      });
    }
    return counts;
  }

  // ─────────────────────────────────────────
  // GET /deliveries/:id/enrollments — List enrollments
  // ─────────────────────────────────────────

  /**
   * Returns a paginated enrollment list for the delivery and requested status.
   * @param actor Authenticated actor.
   * @param deliveryId Delivery whose enrollments are requested.
   * @param query Filters, search, sort and pagination settings.
   * @returns The paginated enrollment response.
   */
  async findMany(
    actor: AuthContext,
    deliveryId: string,
    query: DeliveryEnrollmentListQueryDto,
  ): Promise<DeliveryEnrollmentListResponseDto> {
    const delivery = await this.deliveryAccess.load(actor, deliveryId);
    const { items, total } = await this.enrollments.findMany(delivery.id, delivery.schoolId, query);
    return paginate(items.map(toDeliveryEnrollmentResponse), query.page, query.limit, total);
  }

  // ─────────────────────────────────────────
  // GET /deliveries/:id/enrollable-students — Enrollment picker
  // ─────────────────────────────────────────

  /**
   * Lists students the caller may enroll into the delivery. Scope comes only from
   * DeliveryAccessService (403 student, 404 unassigned) and enrollableStudents (delivery's school).
   * Separate from managed students on purpose: finding a student here grants no management rights.
   * @param actor Authenticated actor.
   * @param deliveryId Delivery being enrolled into.
   * @param query Optional search text and page settings.
   * @returns Paginated picker rows; see EnrollableStudentResponseDto for the only allowed fields.
   */
  async findEnrollable(
    actor: AuthContext,
    deliveryId: string,
    query: EnrollableStudentQueryDto,
  ): Promise<EnrollableStudentListResponseDto> {
    const delivery = await this.deliveryAccess.load(actor, deliveryId);
    const { items, total } = await this.enrollments.findEnrollable(
      enrollableStudents(actor, delivery.schoolId),
      delivery.id,
      query,
    );
    return paginate(items.map(toEnrollableStudentResponse), query.page, query.limit, total);
  }

  // ─────────────────────────────────────────
  // DELETE /deliveries/:id/enrollments/:studentId — Remove an enrollment
  // ─────────────────────────────────────────

  /**
   * Removes an active enrollment; repeated removal is a successful no-op.
   * @param actor Authenticated actor.
   * @param deliveryId Delivery that owns the enrollment.
   * @param studentId Student whose enrollment is removed.
   * @throws NotFoundException when the delivery or enrollment is missing.
   * @throws ConflictException when the enrollment is completed.
   */
  async remove(actor: AuthContext, deliveryId: string, studentId: string): Promise<void> {
    const delivery = await this.deliveryAccess.load(actor, deliveryId);
    const [removed] = await this.enrollments.removeActive(
      delivery.id,
      delivery.schoolId,
      studentId,
      actor.userId,
    );
    if (!removed) {
      const existing = await this.enrollments.findOne(delivery.id, delivery.schoolId, studentId);
      if (!existing) {
        throw new NotFoundException(API_ERROR.ENROLLMENT_NOT_FOUND);
      }
      if (existing.status === EnrollmentStatus.COMPLETED) {
        throw new ConflictException(API_ERROR.ENROLLMENT_NOT_ACTIVE);
      }
      // Already REMOVED: a retry, so nothing new to log.
      return;
    }
    this.logger.info(
      {
        actorId: actor.userId,
        action: 'remove',
        deliveryId: delivery.id,
        schoolId: delivery.schoolId,
        studentId,
      },
      'Delivery enrollment removed',
    );
    // Re-enrolling clears ended_by/ended_at, so this entry is the lasting record of who removed whom.
    await this.audit.record(actor, {
      action: 'delivery.student_removed',
      target: { id: delivery.id, name: delivery.name },
      schoolId: delivery.schoolId,
      details: { student: { id: studentId, ...removed.student.user } },
    });
  }

  // ─────────────────────────────────────────
  // Transaction helpers
  // ─────────────────────────────────────────

  /**
   * Validates every requested profile in the delivery's school before writing enrollments.
   * Validation and enrollment writes share one transaction, so invalid input causes no partial writes.
   * @param delivery Delivery being enrolled.
   * @param studentIds Deduplicated student IDs.
   * @param actorId Authenticated actor ID used as enrollment owner.
   * @returns The counts, and the students this call enrolled.
   * @throws NotFoundException when any requested student profile is missing in the delivery's school.
   * @throws ConflictException when any student is inactive.
   */
  private async enrollStudents(
    delivery: { id: string; schoolId: string },
    studentIds: string[],
    actorId: string,
  ): Promise<EnrollmentResult> {
    return this.enrollments.transaction(async (tx) => {
      const students = await this.enrollments.findStudents(tx, delivery.schoolId, studentIds);
      const byId = new Map(students.map((student) => [student.userId, student]));
      const missingIds = studentIds.filter((studentId) => !byId.has(studentId));
      if (missingIds.length > 0) {
        throw new NotFoundException({
          ...API_ERROR.STUDENT_NOT_FOUND,
          details: { studentIds: missingIds },
        });
      }

      const inactiveIds = studentIds.filter(
        (studentId) => assigneeBlocker(byId.get(studentId)?.user.status) !== null,
      );
      if (inactiveIds.length > 0) {
        throw new ConflictException({
          ...API_ERROR.STUDENT_NOT_ACTIVE,
          details: { studentIds: inactiveIds },
        });
      }

      const { counts, oldStatusById } = await this.enrollStudentsInTransaction(
        tx,
        delivery,
        studentIds,
        actorId,
      );
      return {
        counts,
        students: students
          .filter(({ userId }) => oldStatusById.get(userId) !== EnrollmentStatus.ACTIVE)
          .map(({ userId, user }) => ({
            id: userId,
            name: user.name,
            steamxId: user.steamxId,
            oldStatus: oldStatusById.get(userId) ?? null,
          })),
      };
    });
  }

  /**
   * Creates missing rows, reactivates removed/completed rows, and counts active rows as unchanged.
   * @param tx Current transaction.
   * @param delivery Delivery being enrolled.
   * @param studentIds Validated student IDs.
   * @param actorId Authenticated actor ID used as enrollment owner.
   * @returns The counts, and the enrollment status each student had before.
   */
  private async enrollStudentsInTransaction(
    tx: Prisma.TransactionClient,
    delivery: { id: string; schoolId: string },
    studentIds: string[],
    actorId: string,
  ): Promise<{
    counts: EnrollmentCountsResponseDto;
    oldStatusById: Map<string, EnrollmentStatus>;
  }> {
    const existing = await this.enrollments.findExisting(
      tx,
      delivery.id,
      delivery.schoolId,
      studentIds,
    );
    const existingByStudent = new Map(existing.map((row) => [row.studentId, row.status]));
    const newStudentIds = studentIds.filter((studentId) => !existingByStudent.has(studentId));
    const inactiveEnrollmentIds = studentIds.filter((studentId) => {
      const status = existingByStudent.get(studentId);
      return status === EnrollmentStatus.REMOVED || status === EnrollmentStatus.COMPLETED;
    });
    const enrolled =
      newStudentIds.length === 0
        ? 0
        : (
            await this.enrollments.createMany(
              tx,
              delivery.id,
              delivery.schoolId,
              newStudentIds,
              actorId,
            )
          ).count;
    const reactivated =
      inactiveEnrollmentIds.length === 0
        ? 0
        : (
            await this.enrollments.reactivateMany(
              tx,
              delivery.id,
              delivery.schoolId,
              inactiveEnrollmentIds,
              actorId,
            )
          ).count;
    return {
      counts: {
        enrolled,
        reactivated,
        alreadyEnrolled: studentIds.length - enrolled - reactivated,
      },
      oldStatusById: existingByStudent,
    };
  }

  /**
   * Maps the enrollment trigger's rejections to the errors the pre-checks give. They are reached only
   * when the delivery, student or term changes between the pre-check and the write.
   * @param error Error raised while writing enrollments.
   * @throws ConflictException when the student or delivery is no longer ACTIVE.
   * @throws ForbiddenException when course access is no longer current.
   */
  private mapEnrollmentWriteError(error: unknown): void {
    if (!isDbGuardViolation(error)) {
      return;
    }
    const reason = getPrismaReason(error).toLowerCase();
    if (reason.includes('delivery_enrollments require an active student')) {
      throw new ConflictException(API_ERROR.STUDENT_NOT_ACTIVE);
    }
    if (reason.includes('delivery_enrollments require an active delivery')) {
      throw new ConflictException(API_ERROR.DELIVERY_NOT_ACTIVE);
    }
    if (reason.includes('delivery_enrollments require current course access')) {
      throw new ForbiddenException(API_ERROR.SUBSCRIPTION_EXPIRED);
    }
  }

  /**
   * Writes the structured summary for one enrollment request.
   * @param actor Authenticated actor.
   * @param deliveryId Delivery that was processed.
   * @param schoolId School that owns the delivery.
   * @param counts Enrollment result counts.
   */
  private logEnrollment(
    actor: AuthContext,
    deliveryId: string,
    schoolId: string,
    counts: EnrollmentCountsResponseDto,
  ): void {
    this.logger.info(
      {
        actorId: actor.userId,
        action: 'enroll',
        deliveryId,
        schoolId,
        enrolled: counts.enrolled,
        reactivated: counts.reactivated,
        alreadyEnrolled: counts.alreadyEnrolled,
      },
      'Delivery enrollments processed',
    );
  }
}
