/** Exposes the printable report of one school to admins. */
import { Controller, Get, Header, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator.js';
import { RequirePermission } from '../auth/decorators/require-permission.decorator.js';
import { PERMISSION } from '../auth/permissions.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { ApiProtectedController } from '../common/decorators/api-protected-controller.decorator.js';
import { SchoolReportQueryDto } from './dto/school-report-query.dto.js';
import { SchoolReportResponseDto } from './dto/school-report-response.dto.js';
import { SchoolReportService } from './school-report.service.js';

@ApiTags('Schools')
@ApiProtectedController()
@RequirePermission(PERMISSION.SCHOOL_READ)
@ApiForbiddenResponse({ description: 'Requires school.read, which only admins have.' })
@Controller({ path: 'schools/:id/report' })
export class SchoolReportController {
  constructor(private readonly reports: SchoolReportService) {}

  // ─────────────────────────────────────────
  // GET /schools/:id/report — School report
  // ─────────────────────────────────────────

  /** Returns what the school subscribed to and how far teaching has got. */
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Read the report of a school',
    description:
      'The period decides which subscriptions are listed and what counts as taught in the period. Everything else is as of today. Days are India time. Not paginated: it holds one school.',
  })
  @ApiOkResponse({ type: SchoolReportResponseDto })
  @ApiBadRequestResponse({
    description: 'The school ID or a date is invalid, or `from` is after `to`.',
  })
  @ApiNotFoundResponse({ description: 'School not found.' })
  findReport(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) schoolId: string,
    @Query() query: SchoolReportQueryDto,
  ): Promise<SchoolReportResponseDto> {
    return this.reports.findReport(actor, schoolId, query);
  }
}
