import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DeliveryStatus } from '../generated/prisma/client.js';
import { PinoLogger } from 'nestjs-pino';
import {
  getPostgresCode,
  getPrismaReason,
  isForeignKeyViolation,
  isPrismaKnownError,
  throwConflictOnDuplicate,
  throwNotFoundOnMissing,
} from '../common/errors/prisma-error.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { paginate } from '../common/pagination/paginate.js';
import type { PaginationResponseDto } from '../common/pagination/pagination-response.dto.js';
import { SchoolsService } from '../schools/schools.service.js';
import { resolveSchoolScope } from '../access/school-scope.js';
import { deliveryDisplayName } from '../access/delivery-access.service.js';
import { deliveryVisibility } from '../access/delivery-visibility.js';
import { auditChanges, type AuditSnapshot } from '../audit/audit-changes.js';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { CourseEntitlementService } from '../entitlement/course-entitlement.service.js';
import { DeliveryEntitlementService } from '../entitlement/delivery-entitlement.service.js';
import type { CreateDeliveryDto } from './dto/create-delivery.dto.js';
import type { DeliveryListQueryDto } from './dto/delivery-list-query.dto.js';
import type { DeliveryResponseDto } from './dto/delivery-response.dto.js';
import type { UpdateDeliveryLabelDto } from './dto/update-delivery-label.dto.js';
import type { UpdateDeliveryStatusDto } from './dto/update-delivery-status.dto.js';
import { toDeliveryResponse } from './deliveries.mapper.js';
import { DeliveriesRepository, type DeliveryRecord } from './deliveries.repository.js';
import { assertPlatformStaff } from '../auth/assert-platform-staff.js';

function deliverySnapshot(delivery: DeliveryRecord): AuditSnapshot {
  return { label: delivery.label, academicYear: delivery.academicYear, status: delivery.status };
}

/**
 * Applies school, subscription, and delivery lifecycle rules before repository writes.
 * The database repeats critical activation checks to protect concurrent requests.
 */
@Injectable()
export class DeliveriesService {
  constructor(
    private readonly deliveries: DeliveriesRepository,
    private readonly schools: SchoolsService,
    private readonly courseEntitlement: CourseEntitlementService,
    private readonly deliveryEntitlement: DeliveryEntitlementService,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(DeliveriesService.name);
  }

  // ─────────────────────────────────────────
  // POST /deliveries — Create a delivery
  // ─────────────────────────────────────────
  /**
   * Creates an ACTIVE delivery after scope, course, subscription, and capacity checks.
   * @param actor Authenticated actor.
   * @param body Delivery details, including requested school.
   * @returns The created delivery response.
   * @throws NotFoundException for missing or out-of-scope records; ConflictException for invalid course, duplicate, or cap; ForbiddenException without current access.
   */
  async create(actor: AuthContext, body: CreateDeliveryDto): Promise<DeliveryResponseDto> {
    const school = await this.schools.resolveActiveSchool(actor, body.schoolId);
    const scope = school.id;

    if (!(await this.deliveries.findCourse(body.courseId))) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    await this.assertActivatable(scope, body.courseId);

    try {
      // The database trigger repeats the cap check under a subscription-row lock to serialize races.
      const delivery = await this.deliveries.create(body, scope);
      this.logger.info(
        {
          actorId: actor.userId,
          action: 'create',
          deliveryId: delivery.id,
          schoolId: delivery.schoolId,
          courseId: delivery.courseId,
        },
        'Delivery created',
      );
      await this.audit.record(actor, {
        action: 'delivery.created',
        target: { id: delivery.id, name: deliveryDisplayName(delivery) },
        schoolId: delivery.schoolId,
        changes: auditChanges(null, deliverySnapshot(delivery)),
      });
      return this.toResponse(delivery);
    } catch (error) {
      throwConflictOnDuplicate(error, API_ERROR.DELIVERY_ALREADY_EXISTS);
      await this.mapDeliveryWriteError(error, scope, body.courseId);
      throw error;
    }
  }

  /**
   * Renames a delivery under actor school scope without requiring an active subscription.
   * @param actor Authenticated actor.
   * @param id Delivery UUID.
   * @param body New delivery label.
   * @returns The delivery response with a newly derived display name.
   * @throws NotFoundException when the delivery is missing or out of scope.
   * @throws ConflictException when the label is already used for the school, course, and year.
   */
  async updateLabel(
    actor: AuthContext,
    id: string,
    body: UpdateDeliveryLabelDto,
  ): Promise<DeliveryResponseDto> {
    const scope = resolveSchoolScope(actor);
    try {
      const current = await this.deliveries.findById(id, scope, deliveryVisibility(actor));
      const delivery = await this.deliveries.updateLabel(
        id,
        scope,
        deliveryVisibility(actor),
        body.label,
      );
      if (!current || !delivery) {
        throw new NotFoundException(API_ERROR.NOT_FOUND);
      }
      this.logger.info(
        {
          actorId: actor.userId,
          action: 'label_change',
          deliveryId: delivery.id,
          schoolId: delivery.schoolId,
          courseId: delivery.courseId,
        },
        'Delivery label changed',
      );
      await this.audit.record(actor, {
        action: 'delivery.label_changed',
        target: { id: delivery.id, name: deliveryDisplayName(delivery) },
        schoolId: delivery.schoolId,
        changes: auditChanges(deliverySnapshot(current), deliverySnapshot(delivery)),
      });
      return this.toResponse(delivery);
    } catch (error) {
      throwConflictOnDuplicate(error, API_ERROR.DELIVERY_ALREADY_EXISTS);
      throw error;
    }
  }

  // ─────────────────────────────────────────
  // GET /deliveries — List deliveries
  // ─────────────────────────────────────────
  /**
   * Lists scoped deliveries with their derived fields.
   * @param actor Authenticated actor; school staff are filtered to active assignments.
   * @param query School scope, filters, and page settings.
   * @returns A paginated delivery response.
   */
  async findMany(
    actor: AuthContext,
    query: DeliveryListQueryDto,
  ): Promise<PaginationResponseDto<DeliveryResponseDto>> {
    const scope = resolveSchoolScope(actor, query.schoolId);
    const { items, total } = await this.deliveries.findMany(scope, actor, query);
    return paginate(await this.toResponses(items), query.page, query.limit, total);
  }

  // ─────────────────────────────────────────
  // GET /deliveries/:id — Get a delivery
  // ─────────────────────────────────────────
  /**
   * Reads a scoped delivery; school-staff visibility is further limited to active assignments.
   * @param actor Authenticated actor.
   * @param id Delivery UUID.
   * @returns The delivery and current subscription state.
   * @throws NotFoundException when the delivery is missing, foreign, or not assigned to the teacher.
   */
  async findById(actor: AuthContext, id: string): Promise<DeliveryResponseDto> {
    const scope = resolveSchoolScope(actor);
    const delivery = await this.deliveries.findById(id, scope, deliveryVisibility(actor));
    if (!delivery) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return this.toResponse(delivery);
  }

  // ─────────────────────────────────────────
  // PATCH /deliveries/:id/status — Change delivery status
  // ─────────────────────────────────────────
  /**
   * Changes delivery status; activation requires a current subscription and available capacity.
   * @param actor Authenticated actor.
   * @param id Delivery UUID.
   * @param body Target status.
   * @returns The updated delivery and current subscription state.
   * @throws NotFoundException if missing; ConflictException for inactive school, inactive course or cap; ForbiddenException without current access.
   */
  async updateStatus(
    actor: AuthContext,
    id: string,
    body: UpdateDeliveryStatusDto,
  ): Promise<DeliveryResponseDto> {
    const scope = resolveSchoolScope(actor);
    const current = await this.deliveries.findById(id, scope, deliveryVisibility(actor));
    if (!current) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    if (current.status === body.status) {
      return this.toResponse(current);
    }
    if (body.status === DeliveryStatus.ACTIVE) {
      // Same activation rule as create, so an INACTIVE school is rejected here too (409 SCHOOL_INACTIVE).
      await this.assertActivatable(current.schoolId, current.courseId);
    }

    try {
      const delivery = await this.deliveries.updateStatus(id, scope, body.status);
      if (!delivery) {
        throw new NotFoundException(API_ERROR.NOT_FOUND);
      }
      this.logger.info(
        {
          actorId: actor.userId,
          action: 'status_change',
          deliveryId: delivery.id,
          schoolId: delivery.schoolId,
          courseId: delivery.courseId,
        },
        'Delivery status changed',
      );
      await this.audit.record(actor, {
        action: 'delivery.status_changed',
        target: { id: delivery.id, name: deliveryDisplayName(delivery) },
        schoolId: delivery.schoolId,
        changes: auditChanges(deliverySnapshot(current), deliverySnapshot(delivery)),
      });
      return this.toResponse(delivery);
    } catch (error) {
      await this.mapDeliveryWriteError(error, current.schoolId, current.courseId);
      throw error;
    }
  }

  // ─────────────────────────────────────────
  // DELETE /deliveries/:id — Delete an unused delivery
  // ─────────────────────────────────────────
  /**
   * Deletes an unused delivery under admin-only access and the selected school scope.
   * @param actor Authenticated platform-staff actor.
   * @param id Delivery UUID.
   * @throws NotFoundException when missing or outside scope.
   * @throws ConflictException when enrollments or assignments still reference the delivery.
   */
  async delete(actor: AuthContext, id: string): Promise<void> {
    assertPlatformStaff(actor);
    const scope = resolveSchoolScope(actor);
    const current = await this.deliveries.findById(id, scope, {});
    try {
      const result = await this.deliveries.delete(id, scope);
      if (!current || !result) {
        throw new NotFoundException(API_ERROR.NOT_FOUND);
      }
      if (result.enrollments > 0 || result.assignments > 0) {
        const blockers: string[] = [];
        if (result.enrollments > 0) {
          blockers.push(`${result.enrollments} enrollment(s)`);
        }
        if (result.assignments > 0) {
          blockers.push(`${result.assignments} assignment(s)`);
        }
        throw new ConflictException({
          ...API_ERROR.RESOURCE_IN_USE,
          message: `Delivery cannot be deleted because it has ${blockers.join(' and ')}; set the delivery INACTIVE instead.`,
          details: {
            enrollments: result.enrollments,
            assignments: result.assignments,
          },
        });
      }
      this.logger.info(
        {
          actorId: actor.userId,
          action: 'delete',
          deliveryId: id,
          timestamp: new Date().toISOString(),
        },
        'Delivery deleted',
      );
      await this.audit.record(actor, {
        action: 'delivery.deleted',
        target: { id: current.id, name: deliveryDisplayName(current) },
        schoolId: current.schoolId,
        changes: auditChanges(deliverySnapshot(current), null),
      });
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        throw new ConflictException({
          ...API_ERROR.RESOURCE_IN_USE,
          message:
            'Delivery cannot be deleted because it has dependent records; set the delivery INACTIVE instead.',
          details: { blockers: ['dependent records'] },
        });
      }
      throwNotFoundOnMissing(error);
      throw error;
    }
  }

  /** Adds current course access and student counts, with one query each for the whole page. */
  private async toResponses(deliveries: DeliveryRecord[]): Promise<DeliveryResponseDto[]> {
    const [activity, studentCounts] = await Promise.all([
      this.courseEntitlement.getCourseAccessibility(
        deliveries.map(({ schoolId, courseId }) => ({ schoolId, courseId })),
      ),
      this.deliveries.countActiveEnrollments(deliveries.map(({ id }) => id)),
    ]);
    const activeByPair = new Map(
      activity.map(({ schoolId, courseId, accessible }) => [`${schoolId}:${courseId}`, accessible]),
    );
    return deliveries.map((delivery) => {
      const subscriptionActive = activeByPair.get(`${delivery.schoolId}:${delivery.courseId}`);
      if (subscriptionActive === undefined) {
        throw new Error('Expected delivery subscription activity to exist');
      }
      return toDeliveryResponse(delivery, subscriptionActive, studentCounts.get(delivery.id) ?? 0);
    });
  }

  private async toResponse(delivery: DeliveryRecord): Promise<DeliveryResponseDto> {
    const [response] = await this.toResponses([delivery]);
    return response!;
  }

  /**
   * Requires the school-course pair to allow an ACTIVE delivery, mapping each blocker to its documented error.
   * @throws ConflictException SCHOOL_INACTIVE, COURSE_NOT_ACTIVE, or DELIVERY_LIMIT_REACHED (with used/max).
   * @throws ForbiddenException SUBSCRIPTION_EXPIRED when the course has no current subscription.
   */
  private async assertActivatable(schoolId: string, courseId: string): Promise<void> {
    const blocker = await this.deliveryEntitlement.getActivationBlocker(schoolId, courseId);
    if (blocker === null) {
      return;
    }
    switch (blocker.reason) {
      case 'SCHOOL_INACTIVE':
        throw new ConflictException(API_ERROR.SCHOOL_INACTIVE);
      case 'COURSE_NOT_ACTIVE':
        throw new ConflictException(API_ERROR.COURSE_NOT_ACTIVE);
      case 'COURSE_NOT_ACCESSIBLE':
        throw new ForbiddenException(API_ERROR.SUBSCRIPTION_EXPIRED);
      case 'DELIVERY_LIMIT_REACHED':
        throw new ConflictException({
          code: API_ERROR.DELIVERY_LIMIT_REACHED.code,
          message: `Active delivery limit reached (${blocker.used}/${blocker.max} used)`,
        });
    }
  }

  /**
   * Converts recognized database trigger failures to delivery domain errors.
   * @param error Error raised by the delivery write.
   * @param schoolId School that owns the delivery.
   * @param courseId Course whose subscription rules apply.
   * @throws ConflictException when the course is inactive or its delivery cap is reached.
   * @throws ForbiddenException when the subscription is no longer current.
   */
  private async mapDeliveryWriteError(
    error: unknown,
    schoolId: string,
    courseId: string,
  ): Promise<void> {
    if (
      (isPrismaKnownError(error) && error.code === 'P2004') ||
      getPostgresCode(error) === '23000'
    ) {
      const reason = getPrismaReason(error).toLowerCase();
      if (reason.includes('deliveries exceed the subscription delivery limit')) {
        const max = await this.courseEntitlement.getCurrentDeliveryLimit(schoolId, courseId);
        const used = await this.deliveries.countActiveDeliveries(schoolId, courseId);
        throw new ConflictException({
          code: API_ERROR.DELIVERY_LIMIT_REACHED.code,
          message:
            max === null
              ? API_ERROR.DELIVERY_LIMIT_REACHED.message
              : `Active delivery limit reached (${used}/${max} used)`,
        });
      }
      if (reason.includes('deliveries require a current subscription')) {
        throw new ForbiddenException(API_ERROR.SUBSCRIPTION_EXPIRED);
      }
      // On insert, trg_deliveries_reject_archived_course fires before the subscription trigger.
      if (
        reason.includes('deliveries require an active course') ||
        reason.includes('deliveries cannot reference an archived course')
      ) {
        throw new ConflictException(API_ERROR.COURSE_NOT_ACTIVE);
      }
    }
  }
}
