import { Controller, Get } from '@nestjs/common';
import { ApiForbiddenResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../auth/decorators/require-permission.decorator.js';
import { PERMISSION } from '../auth/permissions.js';
import { ApiProtectedController } from '../common/decorators/api-protected-controller.decorator.js';
import { AdminAttentionResponseDto } from './dto/admin-attention-response.dto.js';
import { AdminSummaryResponseDto } from './dto/admin-summary-response.dto.js';
import { DashboardService } from './dashboard.service.js';

@ApiTags('Dashboard')
@ApiProtectedController()
@ApiForbiddenResponse({
  description: 'The required permission is missing, or Origin is invalid.',
})
@Controller({ path: 'dashboard' })
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  // ─────────────────────────────────────────
  // GET /dashboard/admin/summary — Admin dashboard summary
  // ─────────────────────────────────────────
  @RequirePermission(PERMISSION.DASHBOARD_ADMIN)
  @Get('admin/summary')
  @ApiOperation({ summary: 'Get admin dashboard summary' })
  @ApiOkResponse({ description: 'Admin dashboard KPI summary.', type: AdminSummaryResponseDto })
  getAdminSummary(): Promise<AdminSummaryResponseDto> {
    return this.dashboard.getAdminSummary();
  }

  // ─────────────────────────────────────────
  // GET /dashboard/admin/attention — Admin dashboard needs attention
  // ─────────────────────────────────────────
  @RequirePermission(PERMISSION.DASHBOARD_ADMIN)
  @Get('admin/attention')
  @ApiOperation({ summary: 'Get admin dashboard items needing attention' })
  @ApiOkResponse({
    description: 'Admin dashboard items requiring follow-up.',
    type: AdminAttentionResponseDto,
  })
  getAdminAttention(): Promise<AdminAttentionResponseDto> {
    return this.dashboard.getAdminAttention();
  }
}
