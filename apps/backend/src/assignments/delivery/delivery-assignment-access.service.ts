/** Applies active-teacher visibility and release-equivalent write eligibility to assignments. */
import { ConflictException, Injectable } from '@nestjs/common';
import { NotFoundException } from '@nestjs/common';
import { DeliveryStatus } from '../../generated/prisma/client.js';
import type { AuthContext } from '../../auth/types/auth-context.js';
import { API_ERROR } from '../../common/errors/api-errors.js';
import { CourseEntitlementService } from '../../entitlement/course-entitlement.service.js';
import { DeliveryAccessService } from '../../access/delivery-access.service.js';
import type { AssignmentDetailRecord } from './delivery-assignments.repository.js';
import { DeliveryAssignmentsRepository } from './delivery-assignments.repository.js';

/** Provides delivery lookup and write checks shared by assignment CRUD and publishing. */
@Injectable()
export class DeliveryAssignmentAccessService {
  constructor(
    private readonly deliveryAccess: DeliveryAccessService,
    private readonly courseEntitlement: CourseEntitlementService,
    private readonly assignments: DeliveryAssignmentsRepository,
  ) {}

  /** Loads an assignment in its delivery scope so missing and foreign IDs share a 404. */
  async requireAssignment(
    deliveryId: string,
    assignmentId: string,
  ): Promise<AssignmentDetailRecord> {
    const assignment = await this.assignments.findById(deliveryId, assignmentId);
    if (!assignment) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return assignment;
  }

  /** Loads a delivery after requiring an active teacher assignment, without subscription gating. */
  loadForRead(actor: AuthContext, deliveryId: string) {
    return this.deliveryAccess.load(actor, deliveryId);
  }

  /** Requires active teacher visibility, an ACTIVE delivery, and a current course subscription. */
  async loadForWrite(actor: AuthContext, deliveryId: string) {
    const delivery = await this.deliveryAccess.load(actor, deliveryId);
    await this.assertWriteEligibility(delivery);
    return delivery;
  }

  /** Requires an already-visible delivery to be active and have a current course subscription. */
  async assertWriteEligibility(delivery: {
    status: DeliveryStatus;
    schoolId: string;
    courseId: string;
  }): Promise<void> {
    if (delivery.status !== DeliveryStatus.ACTIVE) {
      throw new ConflictException(API_ERROR.DELIVERY_NOT_ACTIVE);
    }
    await this.courseEntitlement.assertCourseAccessible(delivery.schoolId, delivery.courseId);
  }
}
