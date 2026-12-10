import { Controller, Get } from '@nestjs/common';
import { ApiForbiddenResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../auth/decorators/require-permission.decorator.js';
import { PERMISSION } from '../auth/permissions.js';
import { ApiProtectedController } from '../common/decorators/api-protected-controller.decorator.js';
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
}
