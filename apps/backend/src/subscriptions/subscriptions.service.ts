import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import {
  getPostgresCode,
  getPrismaReason,
  isPrismaKnownError,
} from '../common/errors/prisma-error.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { paginate } from '../common/pagination/paginate.js';
import type { PaginationResponseDto } from '../common/pagination/pagination-response.dto.js';
import { assertPlatformStaff } from '../auth/assert-platform-staff.js';
import { CourseEntitlementService } from '../entitlement/course-entitlement.service.js';
import { auditChanges } from '../audit/audit-changes.js';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import type { CreateSubscriptionDto } from './dto/create-subscription.dto.js';
import type { RenewSubscriptionDto } from './dto/renew-subscription.dto.js';
import type { SubscriptionListQueryDto } from './dto/subscription-list-query.dto.js';
import type { SubscriptionResponseDto } from './dto/subscription-response.dto.js';
import type { UpdateSubscriptionDto } from './dto/update-subscription.dto.js';
import { addDateDays, decideSubscriptionRevoke, toDateOnly } from './subscription-rules.js';
import { toSubscriptionResponse } from './subscriptions.mapper.js';
import { SubscriptionsRepository } from './subscriptions.repository.js';
import type {
  NextTerm,
  SubscriptionEligibilityError,
  SubscriptionRecord,
  SubscriptionSummary,
} from './subscriptions.repository.js';

/**
 * Applies subscription lifecycle rules and maps repository outcomes to API responses.
 * The repository owns persistence and database constraints.
 */
@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly subscriptions: SubscriptionsRepository,
    private readonly courseEntitlement: CourseEntitlementService,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SubscriptionsService.name);
  }

  // ─────────────────────────────────────────
  // POST /subscriptions — Grant a subscription
  // ─────────────────────────────────────────
  /**
   * Grants a term and logs the successful operation.
   * @param actor Platform staff actor.
   * @param body School-course term details.
   * @returns The created term with derived fields.
   * @throws BadRequestException for reversed dates; NotFoundException for missing records; ConflictException for ineligible records or overlap.
   */
  async create(actor: AuthContext, body: CreateSubscriptionDto): Promise<SubscriptionResponseDto> {
    assertPlatformStaff(actor);
    const today = await this.courseEntitlement.businessToday();
    this.assertDateRange(body.startDate, body.endDate);
    try {
      const result = await this.subscriptions.create(body);
      this.throwEligibilityError(result);
      const subscription = result;
      this.logger.info(
        {
          actorId: actor.userId,
          action: 'grant',
          subscriptionId: subscription.id,
          schoolId: subscription.schoolId,
          courseId: subscription.courseId,
        },
        'Subscription granted',
      );
      await this.audit.record(actor, {
        action: 'subscription.granted',
        target: subscriptionTarget(subscription),
        schoolId: subscription.schoolId,
        changes: auditChanges(null, loggedTerm(subscription)),
      });
      return this.toResponse(subscription, today);
    } catch (error) {
      this.throwWriteError(error);
      throw error;
    }
  }

  // ─────────────────────────────────────────
  // GET /subscriptions — List subscriptions
  // ─────────────────────────────────────────
  /**
   * Lists terms with derived fields loaded once for the whole page.
   * @param actor Platform staff actor.
   * @param query Filters and page settings.
   * @returns A paginated response.
   * @throws BadRequestException when endTo is before endFrom.
   */
  async findMany(
    actor: AuthContext,
    query: SubscriptionListQueryDto,
  ): Promise<PaginationResponseDto<SubscriptionResponseDto>> {
    assertPlatformStaff(actor);
    assertEndRange(query.endFrom, query.endTo);
    const today = await this.courseEntitlement.businessToday();
    const { items, total } = await this.subscriptions.findMany(query, today);
    const [summaries, nextTerms] = await Promise.all([
      this.subscriptions.findDerivedFieldsBySchoolCourse(
        items.map(({ schoolId, courseId }) => ({ schoolId, courseId })),
      ),
      this.subscriptions.findNextTerms(items.map(({ id }) => id)),
    ]);
    const summaryByPair = new Map(
      summaries.map((summary) => [`${summary.schoolId}:${summary.courseId}`, summary]),
    );
    return paginate(
      items.map((item) =>
        withSummary(
          item,
          today,
          summaryByPair.get(`${item.schoolId}:${item.courseId}`),
          nextTerms.get(item.id),
        ),
      ),
      query.page,
      query.limit,
      total,
    );
  }

  // ─────────────────────────────────────────
  // GET /subscriptions/:id — Get a subscription
  // ─────────────────────────────────────────
  /**
   * Loads one term.
   * @param actor Platform staff actor.
   * @param id Subscription UUID.
   * @returns The term with derived fields.
   * @throws NotFoundException when the term does not exist.
   */
  async findById(actor: AuthContext, id: string): Promise<SubscriptionResponseDto> {
    assertPlatformStaff(actor);
    const today = await this.courseEntitlement.businessToday();
    const subscription = await this.subscriptions.findById(id);
    if (!subscription) {
      throw new NotFoundException(API_ERROR.SUBSCRIPTION_NOT_FOUND);
    }
    return this.toResponse(subscription, today);
  }

  // ─────────────────────────────────────────
  // PATCH /subscriptions/:id — Update a subscription
  // ─────────────────────────────────────────
  /**
   * Updates allowed term fields.
   * @param actor Platform staff actor.
   * @param id Subscription UUID.
   * @param body End date and/or delivery cap.
   * @returns The updated term with derived fields.
   * @throws BadRequestException for an empty or invalid update; NotFoundException if missing.
   * @throws ConflictException for an inactive course, overlap, or a cap below active use.
   */
  async update(
    actor: AuthContext,
    id: string,
    body: UpdateSubscriptionDto,
  ): Promise<SubscriptionResponseDto> {
    assertPlatformStaff(actor);
    const today = await this.courseEntitlement.businessToday();
    if (Object.values(body).every((value) => value === undefined)) {
      throw new BadRequestException(API_ERROR.EMPTY_UPDATE);
    }

    const current = await this.subscriptions.findById(id);
    if (!current) {
      throw new NotFoundException(API_ERROR.SUBSCRIPTION_NOT_FOUND);
    }
    const currentStart = toDateOnly(current.startDate);
    this.assertDateRange(currentStart, body.endDate ?? toDateOnly(current.endDate));

    try {
      const result = await this.subscriptions.update(id, body);
      if ('missing' in result) {
        throw new NotFoundException(API_ERROR.SUBSCRIPTION_NOT_FOUND);
      }
      this.throwEligibilityError(result);

      this.logger.info(
        {
          actorId: actor.userId,
          action: 'patch',
          subscriptionId: result.record.id,
          schoolId: result.record.schoolId,
          courseId: result.record.courseId,
          before: loggedTerm(current),
          after: loggedTerm(result.record),
        },
        'Subscription updated',
      );
      await this.audit.record(actor, {
        action: 'subscription.updated',
        target: subscriptionTarget(result.record),
        schoolId: result.record.schoolId,
        changes: auditChanges(loggedTerm(current), loggedTerm(result.record)),
      });
      return this.toResponse(result.record, today);
    } catch (error) {
      this.throwWriteError(error);
      throw error;
    }
  }

  // ─────────────────────────────────────────
  // POST /subscriptions/:id/revoke — Revoke a subscription
  // ─────────────────────────────────────────
  /**
   * Deletes a term starting today or later, or ends a current term yesterday.
   * @param actor Platform staff actor.
   * @param id Subscription UUID.
   * @returns No value after the revoke succeeds.
   * @throws NotFoundException if missing; ConflictException if the term already ended.
   */
  async revoke(actor: AuthContext, id: string): Promise<void> {
    assertPlatformStaff(actor);
    const today = await this.courseEntitlement.businessToday();
    const current = await this.subscriptions.findById(id);
    if (!current) {
      throw new NotFoundException(API_ERROR.SUBSCRIPTION_NOT_FOUND);
    }
    const currentStart = toDateOnly(current.startDate);
    const currentEnd = toDateOnly(current.endDate);
    const decision = decideSubscriptionRevoke(currentStart, currentEnd, today);
    if (decision.action === 'REJECT') {
      throw new ConflictException(API_ERROR.SUBSCRIPTION_ALREADY_ENDED);
    }

    const revoked = await this.subscriptions.revoke(id, decision);
    if (!revoked) {
      throw new NotFoundException(API_ERROR.SUBSCRIPTION_NOT_FOUND);
    }
    // DELETE removes the row, so this log is the only record of the term.
    this.logger.info(
      {
        actorId: actor.userId,
        action: 'revoke',
        subscriptionId: current.id,
        schoolId: current.schoolId,
        courseId: current.courseId,
        outcome: decision.action,
        before: loggedTerm(current),
      },
      'Subscription revoked',
    );
    const term = loggedTerm(current);
    await this.audit.record(actor, {
      action: 'subscription.revoked',
      target: subscriptionTarget(current),
      schoolId: current.schoolId,
      changes: auditChanges(
        term,
        decision.action === 'DELETE' ? null : { ...term, endDate: decision.endDate },
      ),
    });
  }

  // ─────────────────────────────────────────
  // POST /subscriptions/:id/renew — Renew a subscription
  // ─────────────────────────────────────────
  /**
   * Creates a new term; omitted start date and delivery cap inherit from the source term.
   * @param actor Platform staff actor.
   * @param id Source subscription UUID.
   * @param body New end date and optional start date or delivery cap.
   * @returns The new term with derived fields.
   * @throws BadRequestException for an invalid date range; NotFoundException if the source is missing.
   * @throws ConflictException for inactive records or overlapping terms.
   */
  async renew(
    actor: AuthContext,
    id: string,
    body: RenewSubscriptionDto,
  ): Promise<SubscriptionResponseDto> {
    assertPlatformStaff(actor);
    const today = await this.courseEntitlement.businessToday();
    const current = await this.subscriptions.findById(id);
    if (!current) {
      throw new NotFoundException(API_ERROR.SUBSCRIPTION_NOT_FOUND);
    }
    const startDate = body.startDate ?? addDateDays(toDateOnly(current.endDate), 1);
    this.assertDateRange(startDate, body.endDate);

    try {
      const result = await this.subscriptions.renew(
        { schoolId: current.schoolId, courseId: current.courseId },
        {
          startDate,
          endDate: body.endDate,
          maxDeliveries: body.maxDeliveries ?? current.maxDeliveries,
        },
      );
      this.throwEligibilityError(result);
      const subscription = result;
      this.logger.info(
        {
          actorId: actor.userId,
          action: 'renew',
          subscriptionId: subscription.id,
          schoolId: subscription.schoolId,
          courseId: subscription.courseId,
          sourceSubscriptionId: current.id,
          after: loggedTerm(subscription),
        },
        'Subscription renewed',
      );
      await this.audit.record(actor, {
        action: 'subscription.renewed',
        target: subscriptionTarget(subscription),
        schoolId: subscription.schoolId,
        changes: auditChanges(loggedTerm(current), loggedTerm(subscription)),
        details: { previousSubscriptionId: current.id },
      });
      return this.toResponse(subscription, today);
    } catch (error) {
      this.throwWriteError(error);
      throw error;
    }
  }

  /**
   * Converts a repository eligibility result to its corresponding API exception.
   * @param result Write result or failed school/course eligibility result.
   * @throws NotFoundException when the school or course is missing.
   * @throws ConflictException when the school or course is inactive.
   */
  private throwEligibilityError<T extends object>(
    result: T | SubscriptionEligibilityError,
  ): asserts result is T {
    if ('schoolNotFound' in result) {
      throw new NotFoundException(missingField('schoolId', 'School not found'));
    }
    if ('schoolInactive' in result) {
      throw new ConflictException(API_ERROR.SCHOOL_INACTIVE);
    }
    if ('courseNotFound' in result) {
      throw new NotFoundException(missingField('courseId', 'Course not found'));
    }
    if ('courseNotActive' in result) {
      throw new ConflictException(API_ERROR.COURSE_NOT_ACTIVE);
    }
  }

  /**
   * Rejects a term whose end date precedes its start date.
   * @param startDate Inclusive term start date.
   * @param endDate Inclusive term end date.
   * @throws BadRequestException when the dates are reversed.
   */
  private assertDateRange(startDate: string, endDate: string): void {
    if (endDate < startDate) {
      throw new BadRequestException(API_ERROR.SUBSCRIPTION_INVALID_DATE_RANGE);
    }
  }

  /**
   * Adds the pair summary and next term, and derives response status from the business date.
   * @param subscription Stored term and related display names.
   * @param today Database business date.
   * @returns The subscription response.
   */
  private async toResponse(
    subscription: SubscriptionRecord,
    today: string,
  ): Promise<SubscriptionResponseDto> {
    const [[summary], nextTerms] = await Promise.all([
      this.subscriptions.findDerivedFieldsBySchoolCourse([
        { schoolId: subscription.schoolId, courseId: subscription.courseId },
      ]),
      this.subscriptions.findNextTerms([subscription.id]),
    ]);
    return withSummary(subscription, today, summary, nextTerms.get(subscription.id));
  }

  /**
   * Maps recognized database constraint failures to subscription domain conflicts.
   * @param error Error raised by a subscription write.
   * @throws ConflictException for overlapping terms, inactive courses, or a cap below active use.
   */
  private throwWriteError(error: unknown): void {
    if (!isPrismaKnownError(error) && getPostgresCode(error) === undefined) {
      return;
    }
    const postgresCode = getPostgresCode(error);
    if (postgresCode === '23P01') {
      throw new ConflictException(API_ERROR.SUBSCRIPTION_OVERLAP);
    }

    if (postgresCode === '23000' || (isPrismaKnownError(error) && error.code === 'P2004')) {
      const reason = getPrismaReason(error).toLowerCase();
      if (
        reason.includes('subscriptions require an active course') ||
        reason.includes('trg_subscriptions_require_active_course')
      ) {
        throw new ConflictException(API_ERROR.COURSE_NOT_ACTIVE);
      }
      if (
        reason.includes('subscriptions.max_deliveries cannot be below') ||
        reason.includes('trg_subscriptions_guard_max_deliveries')
      ) {
        throw new ConflictException(API_ERROR.DELIVERY_CAP_BELOW_ACTIVE);
      }
    }
  }
}

/** Maps a term with its pair summary; the summary query returns a row for every requested pair. */
function withSummary(
  subscription: SubscriptionRecord,
  today: string,
  summary: SubscriptionSummary | undefined,
  nextTerm: NextTerm | undefined,
): SubscriptionResponseDto {
  if (!summary) {
    throw new Error('Expected subscription summary to exist');
  }
  return toSubscriptionResponse(subscription, today, summary, nextTerm ?? null);
}

/** A term has no name of its own. */
function subscriptionTarget({ id, course, school }: SubscriptionRecord) {
  return { id, name: `${course.title} - ${school.name}` };
}

/** The values an admin can grant or change, for the audit log. */
function loggedTerm({ startDate, endDate, maxDeliveries }: SubscriptionRecord) {
  return { startDate: toDateOnly(startDate), endDate: toDateOnly(endDate), maxDeliveries };
}

/** Keeps the shared NOT_FOUND code and names the missing body field so clients can tell which id failed. */
function missingField(field: 'schoolId' | 'courseId', message: string) {
  return { ...API_ERROR.NOT_FOUND, details: [{ field, errors: [message] }] };
}

/** Rejects a list end-date range whose bounds are reversed. */
function assertEndRange(endFrom: string | undefined, endTo: string | undefined): void {
  if (endFrom !== undefined && endTo !== undefined && endTo < endFrom) {
    throw new BadRequestException({
      ...API_ERROR.VALIDATION_ERROR,
      details: [{ field: 'endTo', errors: ['endTo must be on or after endFrom'] }],
    });
  }
}
