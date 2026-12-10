import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema.js';
import {
  AdminAttentionResponseDto,
  DeliveryCapReachedItemDto,
  ExpiringSubscriptionItemDto,
  ProblemAssetItemDto,
  RecentlyExpiredSubscriptionItemDto,
  SetupIncompleteItemDto,
} from './dto/admin-attention-response.dto.js';
import { AdminSummaryResponseDto } from './dto/admin-summary-response.dto.js';
import { DashboardRepository } from './dashboard.repository.js';

@Injectable()
export class DashboardService {
  constructor(
    private readonly dashboard: DashboardRepository,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async getAdminSummary(): Promise<AdminSummaryResponseDto> {
    const summary = await this.dashboard.getAdminSummary();
    return Object.assign(new AdminSummaryResponseDto(), summary);
  }

  async getAdminAttention(): Promise<AdminAttentionResponseDto> {
    const today = await this.dashboard.getBusinessToday();
    const videoProcessingTimeoutMinutes = this.config.get('mediaConvert.processingTimeoutMinutes', {
      infer: true,
    });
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
      this.dashboard.getProblemAssets(videoProcessingTimeoutMinutes),
      this.dashboard.getStorageCleanup(),
    ]);

    return Object.assign(new AdminAttentionResponseDto(), {
      expiringSubscriptions: {
        total: expiringSubscriptions.total,
        items: expiringSubscriptions.items.map((item) =>
          Object.assign(new ExpiringSubscriptionItemDto(), item),
        ),
      },
      recentlyExpired: {
        total: recentlyExpired.total,
        items: recentlyExpired.items.map((item) =>
          Object.assign(new RecentlyExpiredSubscriptionItemDto(), item),
        ),
      },
      setupIncomplete: {
        total: setupIncomplete.total,
        items: setupIncomplete.items.map((item) =>
          Object.assign(new SetupIncompleteItemDto(), item),
        ),
      },
      deliveryCapReached: {
        total: deliveryCapReached.total,
        items: deliveryCapReached.items.map((item) =>
          Object.assign(new DeliveryCapReachedItemDto(), item),
        ),
      },
      problemAssets: {
        total: problemAssets.total,
        items: problemAssets.items.map((item) => Object.assign(new ProblemAssetItemDto(), item)),
      },
      storageCleanup: {
        pending: storageCleanup.pending,
        oldestQueuedAt: storageCleanup.oldestQueuedAt?.toISOString() ?? null,
      },
    });
  }
}
