import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SchoolStatus, UserType, type School } from '../generated/prisma/client.js';
import {
  isForeignKeyViolation,
  throwConflictOnDuplicate,
  throwNotFoundOnMissing,
} from '../common/errors/prisma-error.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { paginate } from '../common/pagination/paginate.js';
import type { PaginationResponseDto } from '../common/pagination/pagination-response.dto.js';
import { resolveSchoolScope } from '../access/school-scope.js';
import { schoolBlocker } from '../entitlement/account-rules.js';
import { assertPlatformStaff } from '../auth/assert-platform-staff.js';
import { getPostgresCode, getPrismaReason } from '../common/errors/prisma-error.js';
import { auditChanges, type AuditSnapshot } from '../audit/audit-changes.js';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import type { CreateSchoolDto } from './dto/create-school.dto.js';
import type { SchoolListQueryDto } from './dto/school-list-query.dto.js';
import type { SchoolPurgeResponseDto } from './dto/school-purge-response.dto.js';
import type { SchoolResponseDto } from './dto/school-response.dto.js';
import type { UpdateSchoolDto } from './dto/update-school.dto.js';
import { toSchoolPurgeResponse, toSchoolResponse } from './schools.mapper.js';
import { SchoolsRepository } from './schools.repository.js';

/** The school fields kept in the audit log. */
function schoolSnapshot(school: School): AuditSnapshot {
  return {
    name: school.name,
    code: school.code,
    status: school.status,
    streetAddress: school.streetAddress,
    city: school.city,
    state: school.state,
    postalCode: school.postalCode,
    country: school.country,
    contactName: school.contactName,
    contactEmail: school.contactEmail,
    contactPhone: school.contactPhone,
  };
}

/** Enforces school access rules, applies school lifecycle behavior, and maps results to API responses. */
@Injectable()
export class SchoolsService implements OnModuleInit {
  /** Injects school persistence and the structured logger. */
  constructor(
    private readonly schools: SchoolsRepository,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SchoolsService.name);
  }

  /**
   * Logs a startup error when the database role cannot execute the purge function.
   * It does not fail startup: one admin-only route must not take the whole API down, and
   * purge itself answers 403 SCHOOL_PURGE_PERMISSION_REQUIRED until the grant exists.
   */
  async onModuleInit(): Promise<void> {
    if (!(await this.schools.canExecutePurge())) {
      this.logger.error(
        'Database role cannot execute public.purge_school(uuid); school purge will return 403. ' +
          'Run GRANT EXECUTE ON FUNCTION public.purge_school(uuid) TO <prod_app_role>; ' +
          'see docs/operations/runbooks/school-purge.md.',
      );
    }
  }

  /**
   * Resolves the caller's school for school-owned writes and requires it to be ACTIVE.
   * Throws SCHOOL_REQUIRED (platform staff without a school), NOT_FOUND, or SCHOOL_INACTIVE.
   */
  async resolveActiveSchool(
    actor: AuthContext,
    requestedSchoolId?: string,
  ): Promise<{ id: string; code: string }> {
    const schoolId = resolveSchoolScope(actor, requestedSchoolId);
    if (!schoolId) {
      throw new BadRequestException(API_ERROR.SCHOOL_REQUIRED);
    }

    const school = await this.schools.findById(schoolId, undefined);
    if (!school) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    if (schoolBlocker(school.status) !== null) {
      throw new ConflictException(API_ERROR.SCHOOL_INACTIVE);
    }
    return { id: school.id, code: school.code };
  }

  /** Loads a school's code for collaborating modules; returns null when the ID does not exist. */
  findCodeById(schoolId: string): Promise<{ code: string } | null> {
    return this.schools.findCodeById(schoolId);
  }

  // ─────────────────────────────────────────
  // POST /schools — Create a school
  // ─────────────────────────────────────────

  /**
   * Creates a school for platform staff and returns its response DTO.
   * Non-platform actors throw 403; duplicate codes throw the school-code conflict.
   */
  async create(actor: AuthContext, body: CreateSchoolDto): Promise<SchoolResponseDto> {
    if (actor.userType !== UserType.PLATFORM_STAFF) {
      // The service keeps the platform-only rule in force even if grants are customized.
      throw new ForbiddenException(API_ERROR.SCHOOL_FORBIDDEN);
    }

    try {
      const school = await this.schools.create(body);
      this.logger.info({ actorId: actor.userId, schoolId: school.id }, 'School created');
      await this.audit.record(actor, {
        action: 'school.created',
        target: { id: school.id, name: school.name },
        schoolId: school.id,
        changes: auditChanges(null, schoolSnapshot(school)),
      });
      return toSchoolResponse(school);
    } catch (error) {
      throwConflictOnDuplicate(error, API_ERROR.SCHOOL_CODE_EXISTS);
      throw error;
    }
  }

  // ─────────────────────────────────────────
  // GET /schools — List schools
  // ─────────────────────────────────────────

  /** Returns a paginated, filtered list; school users are limited to their own school. */
  async findMany(
    actor: AuthContext,
    query: SchoolListQueryDto,
  ): Promise<PaginationResponseDto<SchoolResponseDto>> {
    const scope = resolveSchoolScope(actor);
    const { items, total } = await this.schools.findMany(scope, query);
    return paginate(
      items.map((school) => toSchoolResponse(school)),
      query.page,
      query.limit,
      total,
    );
  }

  // ─────────────────────────────────────────
  // GET /schools/:id — Get a school
  // ─────────────────────────────────────────

  /** Returns a school in caller scope; missing and out-of-scope IDs throw the same 404. */
  async findById(actor: AuthContext, id: string): Promise<SchoolResponseDto> {
    const scope = resolveSchoolScope(actor);
    const school = await this.schools.findById(id, scope);
    if (!school) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return toSchoolResponse(school);
  }

  // ─────────────────────────────────────────
  // PATCH /schools/:id — Update a school
  // ─────────────────────────────────────────

  /**
   * Updates allowed fields in caller scope and returns the school.
   * Empty patches throw 400; missing and foreign IDs throw 404.
   */
  async update(actor: AuthContext, id: string, body: UpdateSchoolDto): Promise<SchoolResponseDto> {
    if (Object.values(body).every((value) => value === undefined)) {
      throw new BadRequestException(API_ERROR.EMPTY_UPDATE);
    }

    const scope = resolveSchoolScope(actor);
    const current = await this.schools.findById(id, scope);
    const school = await this.schools.update(id, scope, body);
    if (!current || !school) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }

    this.logger.info({ actorId: actor.userId, schoolId: school.id }, 'School updated');
    await this.audit.record(actor, {
      action: 'school.updated',
      target: { id: school.id, name: school.name },
      schoolId: school.id,
      changes: auditChanges(schoolSnapshot(current), schoolSnapshot(school)),
    });
    return toSchoolResponse(school);
  }

  // ─────────────────────────────────────────
  // PATCH /schools/:id/status — Update status
  // ─────────────────────────────────────────

  /**
   * Changes a school's active state in caller scope and returns the school.
   * Repeating the current state is a no-op; missing and foreign IDs throw 404.
   */
  async updateStatus(
    actor: AuthContext,
    id: string,
    status: SchoolStatus,
  ): Promise<SchoolResponseDto> {
    const scope = resolveSchoolScope(actor);
    const current = await this.schools.findById(id, scope);
    if (!current) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    if (current.status === status) {
      return toSchoolResponse(current);
    }

    const school = await this.schools.update(id, scope, { status });
    if (!school) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }

    this.logger.info({ actorId: actor.userId, schoolId: school.id }, 'School status changed');
    await this.audit.record(actor, {
      action: 'school.status_changed',
      target: { id: school.id, name: school.name },
      schoolId: school.id,
      changes: auditChanges({ status: current.status }, { status: school.status }),
    });
    return toSchoolResponse(school);
  }

  /** Permanently purges an inactive school after exact code confirmation. */
  async purge(
    actor: AuthContext,
    id: string,
    confirmSchoolCode: string,
  ): Promise<SchoolPurgeResponseDto> {
    assertPlatformStaff(actor);
    const school = await this.schools.findById(id, undefined);
    if (!school) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    if (confirmSchoolCode !== school.code) {
      throw new BadRequestException(API_ERROR.SCHOOL_CONFIRMATION_MISMATCH);
    }

    try {
      const counts = await this.schools.purge(id);
      this.logger.info(
        {
          actorId: actor.userId,
          schoolId: id,
          schoolCode: school.code,
          counts,
        },
        'School purged',
      );
      // Written after the purge, which deletes the school's earlier entries.
      await this.audit.record(actor, {
        action: 'school.purged',
        target: { id, name: school.name },
        schoolId: id,
        details: { code: school.code, deletedRows: counts },
      });
      return toSchoolPurgeResponse(counts);
    } catch (error) {
      const postgresCode = getPostgresCode(error);
      const reason = getPrismaReason(error);
      if (postgresCode === '42501') {
        throw new ForbiddenException(API_ERROR.SCHOOL_PURGE_PERMISSION_REQUIRED);
      }
      if (postgresCode === 'P0002' || reason.includes('SCHOOL_NOT_FOUND')) {
        throw new NotFoundException(API_ERROR.NOT_FOUND);
      }
      if (postgresCode === 'P0003' || reason.includes('SCHOOL_NOT_INACTIVE')) {
        throw new ConflictException(API_ERROR.SCHOOL_NOT_INACTIVE);
      }
      if (postgresCode === 'P0004' || reason.includes('SCHOOL_HAS_ACTIVE_SUBSCRIPTION')) {
        throw new ConflictException(API_ERROR.SCHOOL_HAS_ACTIVE_SUBSCRIPTION);
      }
      throw error;
    }
  }

  // ─────────────────────────────────────────
  // DELETE /schools/:id — Delete an unused school
  // ─────────────────────────────────────────

  /** Deletes an unused school; users, subscriptions, deliveries, and FK backstops conflict. */
  async delete(actor: AuthContext, id: string): Promise<void> {
    assertPlatformStaff(actor);
    const current = await this.schools.findById(id, undefined);
    try {
      const result = await this.schools.delete(id);
      if (!current || !result) {
        throw new NotFoundException(API_ERROR.NOT_FOUND);
      }
      if (result.blockers.length > 0) {
        const names = result.blockers.join(', ');
        throw new ConflictException({
          ...API_ERROR.RESOURCE_IN_USE,
          message: `School cannot be deleted because it has ${names}.`,
          details: { blockers: result.blockers },
        });
      }
      this.logger.info({ actorId: actor.userId, schoolId: id }, 'School deleted');
      await this.audit.record(actor, {
        action: 'school.deleted',
        target: { id: current.id, name: current.name },
        schoolId: id,
        changes: auditChanges(schoolSnapshot(current), null),
      });
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        throw new ConflictException({
          ...API_ERROR.RESOURCE_IN_USE,
          message: 'School cannot be deleted because it has dependent records.',
          details: { blockers: ['dependent records'] },
        });
      }
      throwNotFoundOnMissing(error);
      throw error;
    }
  }
}
