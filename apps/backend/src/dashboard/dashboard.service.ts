import { Injectable } from '@nestjs/common';
import { AdminSummaryResponseDto } from './dto/admin-summary-response.dto.js';
import { DashboardRepository } from './dashboard.repository.js';

@Injectable()
export class DashboardService {
  constructor(private readonly dashboard: DashboardRepository) {}

  async getAdminSummary(): Promise<AdminSummaryResponseDto> {
    const summary = await this.dashboard.getAdminSummary();
    return Object.assign(new AdminSummaryResponseDto(), summary);
  }
}
