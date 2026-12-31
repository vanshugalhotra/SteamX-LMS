/** Read-only HTTP access to the audit log. */
import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator.js';
import { RequirePermission } from '../auth/decorators/require-permission.decorator.js';
import { PERMISSION } from '../auth/permissions.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { ApiProtectedController } from '../common/decorators/api-protected-controller.decorator.js';
import { AuditService } from './audit.service.js';
import { AuditLogListQueryDto } from './dto/audit-log-list-query.dto.js';
import { AuditLogListResponseDto } from './dto/audit-log-response.dto.js';

@ApiTags('Audit logs')
@ApiProtectedController()
@ApiForbiddenResponse({ description: 'The audit.read permission is missing, or not an admin.' })
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  // ─────────────────────────────────────────
  // GET /audit-logs — List audit entries
  // ─────────────────────────────────────────

  /** Lists changes made by admins and teachers, newest first. */
  @RequirePermission(PERMISSION.AUDIT_READ)
  @Get()
  @ApiOperation({ summary: 'List audit entries' })
  @ApiOkResponse({ description: 'Entries, newest first.', type: AuditLogListResponseDto })
  @ApiBadRequestResponse({ description: 'A filter or page setting is invalid.' })
  findMany(
    @CurrentAuth() actor: AuthContext,
    @Query() query: AuditLogListQueryDto,
  ): Promise<AuditLogListResponseDto> {
    return this.audit.findMany(actor, query);
  }
}
