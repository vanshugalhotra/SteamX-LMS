/**
 * Answers "is this delivery usable?" (for writes and learning reads) and "may this delivery become ACTIVE?".
 * Takes an already-scoped delivery or school-course pair, never the actor. DB triggers on deliveries,
 * enrollments and releases repeat the parts they can see; see docs/entitlements.md for the pairs.
 */
import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { DeliveryStatus } from '../generated/prisma/client.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { courseBlocker, schoolBlocker } from './account-rules.js';
import { CourseEntitlementService } from './course-entitlement.service.js';

export type DeliveryBlocker = 'DELIVERY_NOT_ACTIVE' | 'COURSE_NOT_ACCESSIBLE';

export type ActivationBlocker =
  | { reason: 'SCHOOL_INACTIVE' | 'COURSE_NOT_ACTIVE' | 'COURSE_NOT_ACCESSIBLE' }
  | { reason: 'DELIVERY_LIMIT_REACHED'; used: number; max: number };

type UsableDelivery = { status: DeliveryStatus; schoolId: string; courseId: string };

/** Whether the delivery itself is ACTIVE. Alone it is the teacher-assignment check; see docs/entitlements.md. */
export function deliveryStatusBlocker(status: DeliveryStatus): 'DELIVERY_NOT_ACTIVE' | null {
  return status === DeliveryStatus.ACTIVE ? null : 'DELIVERY_NOT_ACTIVE';
}

@Injectable()
export class DeliveryEntitlementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly courseEntitlement: CourseEntitlementService,
  ) {}

  /**
   * Whether a delivery is usable for writes and learning reads: ACTIVE, then course accessible.
   * Callers map the reason: writes use assertDeliveryWritable, learning maps DELIVERY_NOT_ACTIVE to 404.
   */
  async getDeliveryBlocker(delivery: UsableDelivery): Promise<DeliveryBlocker | null> {
    const statusBlocker = deliveryStatusBlocker(delivery.status);
    if (statusBlocker !== null) {
      return statusBlocker;
    }
    const accessible = await this.courseEntitlement.isCourseAccessible(
      delivery.schoolId,
      delivery.courseId,
    );
    return accessible ? null : 'COURSE_NOT_ACCESSIBLE';
  }

  /**
   * Requires a delivery to be usable for writes ("writes explain").
   * @throws ConflictException DELIVERY_NOT_ACTIVE when the delivery is not ACTIVE.
   * @throws ForbiddenException SUBSCRIPTION_EXPIRED when the course has no current subscription.
   */
  async assertDeliveryWritable(delivery: UsableDelivery): Promise<void> {
    const blocker = await this.getDeliveryBlocker(delivery);
    if (blocker === 'DELIVERY_NOT_ACTIVE') {
      throw new ConflictException(API_ERROR.DELIVERY_NOT_ACTIVE);
    }
    if (blocker === 'COURSE_NOT_ACCESSIBLE') {
      throw new ForbiddenException(API_ERROR.SUBSCRIPTION_EXPIRED);
    }
  }

  /**
   * Whether a delivery for this school-course pair may be created or reactivated, checked in order:
   * school ACTIVE, course ACTIVE, course accessible, then active-delivery count below the current cap.
   * The deliveries trigger repeats the course, subscription and cap checks under a row lock; the school check is TS-only.
   * @param schoolId School that owns the delivery.
   * @param courseId Course of the delivery; callers check it exists first.
   * @returns The first blocker, or null when activation is allowed.
   */
  async getActivationBlocker(
    schoolId: string,
    courseId: string,
  ): Promise<ActivationBlocker | null> {
    const [school, course] = await Promise.all([
      this.prisma.school.findUnique({ where: { id: schoolId }, select: { status: true } }),
      this.prisma.course.findUnique({ where: { id: courseId }, select: { status: true } }),
    ]);
    const statusBlocker = schoolBlocker(school?.status) ?? courseBlocker(course?.status);
    if (statusBlocker !== null) {
      return { reason: statusBlocker };
    }
    if (!(await this.courseEntitlement.isCourseAccessible(schoolId, courseId))) {
      return { reason: 'COURSE_NOT_ACCESSIBLE' };
    }

    const max = await this.courseEntitlement.getCurrentDeliveryLimit(schoolId, courseId);
    if (max === null) {
      // The term ended between the two reads; same answer as the access check above.
      return { reason: 'COURSE_NOT_ACCESSIBLE' };
    }
    const used = await this.prisma.delivery.count({
      where: { schoolId, courseId, status: DeliveryStatus.ACTIVE },
    });
    return used >= max ? { reason: 'DELIVERY_LIMIT_REACHED', used, max } : null;
  }
}
