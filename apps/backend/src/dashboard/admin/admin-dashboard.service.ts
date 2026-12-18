import { Injectable } from '@nestjs/common';
import { VIDEO_PROCESSING_TIMEOUT_MINUTES } from '../../config/app-constants.js';
import { CourseEntitlementService } from '../../entitlement/course-entitlement.service.js';
import { AdminAttentionResponseDto } from '../dto/admin-attention-response.dto.js';
import { AdminSummaryResponseDto } from '../dto/admin-summary-response.dto.js';
import { AdminDashboardRepository } from './admin-dashboard.repository.js';
import { toAdminSummaryResponse, toStorageCleanup } from './admin-dashboard.mapper.js';

@Injectable()
export class AdminDashboardService {
  constructor(
    private readonly dashboard: AdminDashboardRepository,
    private readonly courseEntitlement: CourseEntitlementService,
  ) {}

  async getSummary(): Promise<AdminSummaryResponseDto> {
    const today = await this.courseEntitlement.businessToday();
    return toAdminSummaryResponse(await this.dashboard.getAdminSummary(today));
  }

  async getAttention(): Promise<AdminAttentionResponseDto> {
    const today = await this.courseEntitlement.businessToday();
    const [
      expiringSubscriptions,
      recentlyExpired,
      setupIncomplete,
      deliveryCapReached,
      problemAssets,
      storageCleanup,
    ] = await Promise.all([
      this.dashboard.getExpiringSubscriptions(today),
      this.dashboard.getRecentlyExpired(today),
      this.dashboard.getSetupIncomplete(today),
      this.dashboard.getDeliveryCapReached(today),
      this.dashboard.getProblemAssets(VIDEO_PROCESSING_TIMEOUT_MINUTES),
      this.dashboard.getStorageCleanup(),
    ]);

    return {
      expiringSubscriptions,
      recentlyExpired,
      setupIncomplete,
      deliveryCapReached,
      problemAssets,
      storageCleanup: toStorageCleanup(storageCleanup),
    };
  }
}
