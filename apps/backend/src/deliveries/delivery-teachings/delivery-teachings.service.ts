/**
 * Marks lessons as taught to a delivery's class. A record for teachers only: it changes no release,
 * student progress or grade.
 */
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { DeliveryAccessService } from '../../access/delivery-access.service.js';
import type { AuditAction } from '../../audit/audit-actions.js';
import { AuditService } from '../../audit/audit.service.js';
import type { AuthContext } from '../../auth/types/auth-context.js';
import { API_ERROR } from '../../common/errors/api-errors.js';
import { getPrismaReason, isDbGuardViolation } from '../../common/errors/prisma-error.js';
import { DeliveryEntitlementService } from '../../entitlement/delivery-entitlement.service.js';
import { ContentStatus } from '../../generated/prisma/client.js';
import type { DeliveryLessonTeachingResponseDto } from './delivery-teaching-response.dto.js';
import { DeliveryTeachingsRepository } from './delivery-teachings.repository.js';

@Injectable()
export class DeliveryTeachingsService {
  constructor(
    private readonly deliveryAccess: DeliveryAccessService,
    private readonly deliveryEntitlement: DeliveryEntitlementService,
    private readonly teachings: DeliveryTeachingsRepository,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(DeliveryTeachingsService.name);
  }

  // ─────────────────────────────────────────
  // PUT /deliveries/:id/teachings/lessons/:lessonId — Mark a lesson as taught
  // ─────────────────────────────────────────

  /** Any ACTIVE lesson counts, released or not. A repeat keeps the first date and teacher. */
  async markTaught(
    actor: AuthContext,
    deliveryId: string,
    lessonId: string,
  ): Promise<DeliveryLessonTeachingResponseDto> {
    const delivery = await this.deliveryAccess.load(actor, deliveryId);
    await this.deliveryEntitlement.assertDeliveryWritable(delivery);
    const lesson = await this.findLesson(delivery.courseId, lessonId);
    if (lesson.module.status !== ContentStatus.ACTIVE) {
      throw new ConflictException(API_ERROR.MODULE_NOT_ACTIVE);
    }
    if (lesson.status !== ContentStatus.ACTIVE) {
      throw new ConflictException(API_ERROR.LESSON_NOT_ACTIVE);
    }

    let result: { taughtAt: Date; created: boolean };
    try {
      result = await this.teachings.create({
        deliveryId: delivery.id,
        lessonId,
        schoolId: delivery.schoolId,
        courseId: delivery.courseId,
        taughtById: actor.userId,
      });
    } catch (error) {
      this.throwIfNoLongerAllowed(error);
      throw error;
    }
    if (result.created) {
      await this.recordChange(actor, 'delivery.lesson_taught', delivery, {
        id: lessonId,
        title: lesson.title,
      });
    }
    return { lessonId, taughtAt: result.taughtAt };
  }

  // ─────────────────────────────────────────
  // DELETE /deliveries/:id/teachings/lessons/:lessonId — Undo the taught mark
  // ─────────────────────────────────────────

  /** Not gated by delivery status or subscription, as unrelease. A repeat does nothing. */
  async undoTaught(actor: AuthContext, deliveryId: string, lessonId: string): Promise<void> {
    const delivery = await this.deliveryAccess.load(actor, deliveryId);
    const lesson = await this.findLesson(delivery.courseId, lessonId);
    const { count } = await this.teachings.delete(delivery.id, lessonId);
    if (count > 0) {
      await this.recordChange(actor, 'delivery.lesson_untaught', delivery, {
        id: lessonId,
        title: lesson.title,
      });
    }
  }

  private async findLesson(courseId: string, lessonId: string) {
    const lesson = await this.teachings.findLesson(courseId, lessonId);
    if (!lesson) {
      throw new NotFoundException(API_ERROR.LESSON_NOT_FOUND);
    }
    return lesson;
  }

  private async recordChange(
    actor: AuthContext,
    action: AuditAction,
    delivery: { id: string; name: string; schoolId: string },
    lesson: { id: string; title: string },
  ): Promise<void> {
    this.logger.info(
      { actorId: actor.userId, action, deliveryId: delivery.id, lessonId: lesson.id },
      'Delivery lesson taught mark changed',
    );
    await this.audit.record(actor, {
      action,
      target: { id: delivery.id, name: delivery.name },
      schoolId: delivery.schoolId,
      details: { lesson },
    });
  }

  /** The trigger repeats the checks above; it rejects when something changed after them. */
  private throwIfNoLongerAllowed(error: unknown): void {
    if (!isDbGuardViolation(error)) {
      return;
    }
    const reason = getPrismaReason(error).toLowerCase();
    if (reason.includes('delivery_lesson_teachings require an active module')) {
      throw new ConflictException(API_ERROR.MODULE_NOT_ACTIVE);
    }
    if (reason.includes('delivery_lesson_teachings require an active lesson')) {
      throw new ConflictException(API_ERROR.LESSON_NOT_ACTIVE);
    }
    if (reason.includes('delivery_lesson_teachings require an active delivery')) {
      throw new ConflictException(API_ERROR.DELIVERY_NOT_ACTIVE);
    }
    if (reason.includes('delivery_lesson_teachings require current course access')) {
      throw new ForbiddenException(API_ERROR.SUBSCRIPTION_EXPIRED);
    }
  }
}
