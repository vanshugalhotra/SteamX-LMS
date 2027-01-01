import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional, IsUUID, Matches } from 'class-validator';
import { USER_ROLE_KEY } from '../../auth/permissions.js';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto.js';
import { SearchQuery } from '../../common/query/list-query.decorators.js';
import {
  AUDIT_ACTIONS,
  AUDIT_TARGET_TYPES,
  type AuditAction,
  type AuditTargetType,
} from '../audit-actions.js';
import { AUDIT_EVENTS, type AuditEvent } from '../audit-events.js';

/** Student work is not recorded, so no entry has the student role. */
const AUDIT_ACTOR_ROLES = [USER_ROLE_KEY.ADMIN, USER_ROLE_KEY.TEACHER] as const;

/**
 * Without an offset, the server would guess which day the admin means. Other ISO 8601 forms, such
 * as week dates, pass IsISO8601 but `new Date()` cannot read them.
 */
const DATE_TIME_WITH_OFFSET =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;

export class AuditLogListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'The person who made the change' })
  @IsOptional()
  @IsUUID()
  actorId?: string;

  @ApiPropertyOptional({
    enum: AUDIT_ACTOR_ROLES,
    description: 'Role of the person who made the change, at the time of the change',
  })
  @IsOptional()
  @IsIn(AUDIT_ACTOR_ROLES)
  actorRole?: (typeof AUDIT_ACTOR_ROLES)[number];

  @ApiPropertyOptional({ enum: AUDIT_ACTIONS })
  @IsOptional()
  @IsIn(AUDIT_ACTIONS)
  action?: AuditAction;

  @ApiPropertyOptional({
    enum: AUDIT_EVENTS,
    description: 'Whether the record itself was added, modified or deleted',
  })
  @IsOptional()
  @IsIn(AUDIT_EVENTS)
  event?: AuditEvent;

  @ApiPropertyOptional({ enum: AUDIT_TARGET_TYPES })
  @IsOptional()
  @IsIn(AUDIT_TARGET_TYPES)
  targetType?: AuditTargetType;

  @ApiPropertyOptional({ format: 'uuid', description: 'History of one record' })
  @IsOptional()
  @IsUUID()
  targetId?: string;

  @ApiPropertyOptional({ format: 'date-time', description: 'At or after this time' })
  @IsOptional()
  @Matches(DATE_TIME_WITH_OFFSET)
  @IsISO8601({ strict: true })
  from?: string;

  @ApiPropertyOptional({ format: 'date-time', description: 'Before this time' })
  @IsOptional()
  @Matches(DATE_TIME_WITH_OFFSET)
  @IsISO8601({ strict: true })
  to?: string;

  @SearchQuery("the person's name or SteamX ID, or the record's name")
  q?: string;
}
