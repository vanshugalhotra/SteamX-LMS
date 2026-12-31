/** Records who changed what, and lists those entries for admins. */
import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { assertPlatformStaff } from '../auth/assert-platform-staff.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { paginate } from '../common/pagination/paginate.js';
import type { PaginationResponseDto } from '../common/pagination/pagination-response.dto.js';
import type { Prisma } from '../generated/prisma/client.js';
import { auditTargetType, type AuditAction } from './audit-actions.js';
import type { AuditChanges } from './audit-changes.js';
import { toAuditLogResponse } from './audit.mapper.js';
import { AuditRepository } from './audit.repository.js';
import type { AuditLogListQueryDto } from './dto/audit-log-list-query.dto.js';
import type { AuditLogResponseDto } from './dto/audit-log-response.dto.js';

export type AuditEntry = {
  action: AuditAction;
  target: { id: string; name: string };
  /** The school the record belongs to; null for central content and platform staff. */
  schoolId: string | null;
  changes?: AuditChanges;
  details?: Prisma.InputJsonObject;
};

@Injectable()
export class AuditService {
  constructor(
    private readonly audit: AuditRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AuditService.name);
  }

  /**
   * Saves one entry. Call it after the change is committed.
   * It never throws: the change is already saved, so the caller must not report a failure.
   * Empty `changes` means the request changed nothing, so nothing is saved.
   */
  async record(actor: AuthContext, entry: AuditEntry): Promise<void> {
    if (entry.changes && Object.keys(entry.changes).length === 0) {
      return;
    }
    try {
      await this.audit.create({
        actorId: actor.userId,
        actorName: actor.name,
        actorSteamxId: actor.steamxId,
        actorRole: actor.roleKey,
        action: entry.action,
        targetType: auditTargetType(entry.action),
        targetId: entry.target.id,
        targetName: entry.target.name,
        schoolId: entry.schoolId,
        changes: entry.changes,
        details: entry.details,
        requestId: this.currentRequestId(),
      });
    } catch (error) {
      this.logger.error(
        { err: error, actorId: actor.userId, action: entry.action, targetId: entry.target.id },
        'Audit entry not saved',
      );
    }
  }

  // ─────────────────────────────────────────
  // GET /audit-logs — List audit entries
  // ─────────────────────────────────────────

  /** Lists entries of every school, newest first. */
  async findMany(
    actor: AuthContext,
    query: AuditLogListQueryDto,
  ): Promise<PaginationResponseDto<AuditLogResponseDto>> {
    assertPlatformStaff(actor);
    const { items, total } = await this.audit.findMany(query);
    return paginate(items.map(toAuditLogResponse), query.page, query.limit, total);
  }

  /** Deletes entries older than 2 years and returns how many. Used by the audit-cleanup script. */
  deleteExpired(): Promise<number> {
    return this.audit.deleteExpired();
  }

  /** The id RequestContextMiddleware put on this request's logger, to find its log lines. */
  private currentRequestId(): string | null {
    const requestId: unknown = this.logger.logger.bindings().requestId;
    return typeof requestId === 'string' ? requestId : null;
  }
}
