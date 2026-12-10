import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema.js';
import { AdminAttentionResponseDto } from './dto/admin-attention-response.dto.js';
import { AdminSummaryResponseDto } from './dto/admin-summary-response.dto.js';
import { TeacherDeliveryResponseDto } from './dto/teacher-delivery-response.dto.js';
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

    return {
      expiringSubscriptions: {
        total: expiringSubscriptions.total,
        items: expiringSubscriptions.items,
      },
      recentlyExpired: {
        total: recentlyExpired.total,
        items: recentlyExpired.items,
      },
      setupIncomplete: {
        total: setupIncomplete.total,
        items: setupIncomplete.items,
      },
      deliveryCapReached: {
        total: deliveryCapReached.total,
        items: deliveryCapReached.items,
      },
      problemAssets: {
        total: problemAssets.total,
        items: problemAssets.items,
      },
      storageCleanup: {
        pending: storageCleanup.pending,
        oldestQueuedAt: storageCleanup.oldestQueuedAt?.toISOString() ?? null,
      },
    };
  }

  async getTeacherDeliveries(
    teacherId: string,
    schoolId: string,
  ): Promise<TeacherDeliveryResponseDto[]> {
    const today = await this.dashboard.getBusinessToday();
    const deliveries = await this.dashboard.findTeacherDeliveries(teacherId, schoolId, today);
    return deliveries.map((delivery) =>
      Object.assign(new TeacherDeliveryResponseDto(), {
        deliveryId: delivery.deliveryId,
        label: delivery.label,
        academicYear: delivery.academicYear,
        courseId: delivery.courseId,
        courseTitle: delivery.courseTitle,
        schoolId: delivery.schoolId,
        schoolName: delivery.schoolName,
        enrolledStudents: Number(delivery.enrolledStudents),
        averageProgressPercent: delivery.averageProgressPercent,
        ungradedSubmissions: Number(delivery.ungradedSubmissions),
        releasedLessons: Number(delivery.releasedLessons),
        totalLessons: Number(delivery.totalLessons),
        releaseNudge: delivery.releaseNudge,
        subscriptionEndsOn: delivery.subscriptionEndsOn,
      }),
    );
  }
}
