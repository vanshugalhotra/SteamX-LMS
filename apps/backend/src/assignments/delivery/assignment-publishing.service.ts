/** Applies assignment publish and unpublish checks in the required error-priority order. */
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { AssignmentStatus, LessonAudience } from '../../generated/prisma/client.js';
import { auditChanges } from '../../audit/audit-changes.js';
import { AuditService } from '../../audit/audit.service.js';
import type { AuthContext } from '../../auth/types/auth-context.js';
import { API_ERROR } from '../../common/errors/api-errors.js';
import {
  getPostgresCode,
  getPrismaReason,
  isPrismaKnownError,
} from '../../common/errors/prisma-error.js';
import { LessonsService } from '../../curriculum/lessons/lessons.service.js';
import { assertPublishableBlueprint } from '../blueprint/blueprint.validator.js';
import { toAssignmentBlueprint } from '../blueprint/assignment-blueprint.mapper.js';
import { DeliveryAssignmentAccessService } from './delivery-assignment-access.service.js';
import type { DeliveryAssignmentResponseDto } from '../dto/delivery-assignment-response.dto.js';
import { toDeliveryAssignmentDetailResponse } from './delivery-assignment-response.js';
import {
  DeliveryAssignmentsRepository,
  type AssignmentDetailRecord,
} from './delivery-assignments.repository.js';

/**
 * Publish rules on the assignment's own content. Checked before the write for the usual error
 * order, then again under the row lock, because an edit may commit while the publish waits.
 */
function assertPublishableContent(assignment: AssignmentDetailRecord): void {
  if (assignment.dueAt === null) {
    throw new ConflictException(API_ERROR.ASSIGNMENT_DUE_DATE_REQUIRED);
  }
  assertPublishableBlueprint(toAssignmentBlueprint(assignment));
}

/** Publishes assignments only after delivery, subscription, due-date, blueprint, and lesson checks. */
@Injectable()
export class AssignmentPublishingService {
  constructor(
    private readonly access: DeliveryAssignmentAccessService,
    private readonly assignments: DeliveryAssignmentsRepository,
    private readonly lessons: LessonsService,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AssignmentPublishingService.name);
  }

  /** Publishes a DRAFT or UNPUBLISHED assignment and preserves its first publish timestamp. */
  async publish(
    actor: AuthContext,
    deliveryId: string,
    assignmentId: string,
  ): Promise<DeliveryAssignmentResponseDto> {
    const delivery = await this.access.loadForWrite(actor, deliveryId);
    const current = await this.access.requireAssignment(deliveryId, assignmentId);
    if (current.status === AssignmentStatus.PUBLISHED) {
      return toDeliveryAssignmentDetailResponse(this.assignments, current);
    }
    assertPublishableContent(current);
    if (current.lessonId !== null) {
      const lesson = await this.lessons.findAssignmentAnchor(delivery.courseId, current.lessonId);
      if (!lesson) {
        throw new NotFoundException(API_ERROR.NOT_FOUND);
      }
      if (lesson.audience === LessonAudience.TEACHER_ONLY) {
        throw new ConflictException(API_ERROR.ASSIGNMENT_LESSON_NOT_STUDENT_FACING);
      }
    }

    const updated = await this.publishOrExplain(deliveryId, assignmentId, current);
    if (!updated) {
      const latest = await this.access.requireAssignment(deliveryId, assignmentId);
      if (latest.status === AssignmentStatus.PUBLISHED) {
        return toDeliveryAssignmentDetailResponse(this.assignments, latest);
      }
      throw new ConflictException(API_ERROR.CONFLICT);
    }
    this.logger.info(
      { actorId: actor.userId, deliveryId, assignmentId },
      'Delivery assignment published',
    );
    await this.audit.record(actor, {
      action: 'assignment.published',
      target: { id: updated.id, name: updated.title },
      schoolId: delivery.schoolId,
      changes: auditChanges({ status: current.status }, { status: updated.status }),
      details: { delivery: { id: delivery.id, name: delivery.name } },
    });
    return toDeliveryAssignmentDetailResponse(this.assignments, updated);
  }

  /** Maps the DB anchor-audience guard, reached when the lesson changed after the check above. */
  private async publishOrExplain(
    deliveryId: string,
    assignmentId: string,
    current: { status: AssignmentStatus; publishedAt: Date | null },
  ) {
    try {
      return await this.assignments.publish(
        deliveryId,
        assignmentId,
        current.status,
        current.publishedAt ?? new Date(),
        assertPublishableContent,
      );
    } catch (error) {
      if (
        isPrismaKnownError(error) &&
        (error.code === 'P2004' || getPostgresCode(error) === '23000') &&
        getPrismaReason(error).toLowerCase().includes('require a student anchor lesson')
      ) {
        throw new ConflictException(API_ERROR.ASSIGNMENT_LESSON_NOT_STUDENT_FACING);
      }
      throw error;
    }
  }

  /** Hides a published assignment; repeated unpublishes succeed and DRAFT cannot be unpublished. */
  async unpublish(
    actor: AuthContext,
    deliveryId: string,
    assignmentId: string,
  ): Promise<DeliveryAssignmentResponseDto> {
    const delivery = await this.access.loadForWrite(actor, deliveryId);
    const current = await this.access.requireAssignment(deliveryId, assignmentId);
    if (current.status === AssignmentStatus.UNPUBLISHED) {
      return toDeliveryAssignmentDetailResponse(this.assignments, current);
    }
    if (current.status === AssignmentStatus.DRAFT) {
      throw new ConflictException(API_ERROR.ASSIGNMENT_UNPUBLISHED_FROM_DRAFT);
    }
    const updated = await this.assignments.unpublish(deliveryId, assignmentId, current.status);
    if (!updated) {
      const latest = await this.access.requireAssignment(deliveryId, assignmentId);
      if (latest.status === AssignmentStatus.UNPUBLISHED) {
        return toDeliveryAssignmentDetailResponse(this.assignments, latest);
      }
      throw new ConflictException(API_ERROR.CONFLICT);
    }
    this.logger.info(
      { actorId: actor.userId, deliveryId, assignmentId },
      'Delivery assignment unpublished',
    );
    await this.audit.record(actor, {
      action: 'assignment.unpublished',
      target: { id: updated.id, name: updated.title },
      schoolId: delivery.schoolId,
      changes: auditChanges({ status: current.status }, { status: updated.status }),
      details: { delivery: { id: delivery.id, name: delivery.name } },
    });
    return toDeliveryAssignmentDetailResponse(this.assignments, updated);
  }
}
