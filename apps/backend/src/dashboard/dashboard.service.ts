import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema.js';
import { AdminAttentionResponseDto } from './dto/admin-attention-response.dto.js';
import { AdminSummaryResponseDto } from './dto/admin-summary-response.dto.js';
import { TeacherDeliveryResponseDto } from './dto/teacher-delivery-response.dto.js';
import {
  TeacherAssignmentItemDto,
  TeacherAssignmentListDto,
  TeacherAssignmentsResponseDto,
  TeacherDraftItemDto,
  TeacherDraftListDto,
} from './dto/teacher-assignments-response.dto.js';
import {
  TeacherToGradeItemDto,
  TeacherToGradeResponseDto,
} from './dto/teacher-to-grade-response.dto.js';
import { DashboardRepository } from './dashboard.repository.js';
import { DUE_SOON_DAYS, OVERDUE_LOOKBACK_DAYS } from './dashboard.constants.js';
import { isLate } from '../learning/assignments/student-assignments/assignment-student-rules.js';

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

  async getTeacherToGrade(teacherId: string, schoolId: string): Promise<TeacherToGradeResponseDto> {
    const now = new Date();
    const rows = await this.dashboard.getTeacherToGrade(teacherId, schoolId);
    return Object.assign(new TeacherToGradeResponseDto(), {
      total: rows[0] ? Number(rows[0].total) : 0,
      items: rows.map((row) =>
        Object.assign(new TeacherToGradeItemDto(), {
          submissionId: row.submissionId,
          assignmentId: row.assignmentId,
          assignmentTitle: row.assignmentTitle,
          deliveryId: row.deliveryId,
          deliveryLabel: row.deliveryLabel,
          courseTitle: row.courseTitle,
          studentId: row.studentId,
          studentName: row.studentName,
          submittedAt: row.submittedAt.toISOString(),
          isLate: isLate(
            { submittedAt: row.submittedAt, dueAtAtSubmission: row.dueAtAtSubmission },
            null,
            now,
          ),
        }),
      ),
    });
  }

  async getTeacherAssignments(
    teacherId: string,
    schoolId: string,
  ): Promise<TeacherAssignmentsResponseDto> {
    const now = new Date();
    const dueSoonEnd = new Date(now.getTime() + DUE_SOON_DAYS * 24 * 60 * 60 * 1000);
    const overdueStart = new Date(now.getTime() - OVERDUE_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
    const [dueSoonRows, overdueRows, draftRows] = await Promise.all([
      this.dashboard.getTeacherDueSoon(teacherId, schoolId, now, dueSoonEnd),
      this.dashboard.getTeacherOverdue(teacherId, schoolId, now, overdueStart),
      this.dashboard.getTeacherDrafts(teacherId, schoolId),
    ]);

    return Object.assign(new TeacherAssignmentsResponseDto(), {
      dueSoon: Object.assign(new TeacherAssignmentListDto(), {
        total: dueSoonRows[0] ? Number(dueSoonRows[0].total) : 0,
        items: dueSoonRows.map((row) =>
          Object.assign(new TeacherAssignmentItemDto(), {
            assignmentId: row.assignmentId,
            title: row.title,
            deliveryId: row.deliveryId,
            deliveryLabel: row.deliveryLabel,
            courseTitle: row.courseTitle,
            dueAt: row.dueAt.toISOString(),
            submittedCount: Number(row.submittedCount),
            enrolledCount: Number(row.enrolledCount),
          }),
        ),
      }),
      overdue: Object.assign(new TeacherAssignmentListDto(), {
        total: overdueRows[0] ? Number(overdueRows[0].total) : 0,
        items: overdueRows.map((row) =>
          Object.assign(new TeacherAssignmentItemDto(), {
            assignmentId: row.assignmentId,
            title: row.title,
            deliveryId: row.deliveryId,
            deliveryLabel: row.deliveryLabel,
            courseTitle: row.courseTitle,
            dueAt: row.dueAt.toISOString(),
            submittedCount: Number(row.submittedCount),
            enrolledCount: Number(row.enrolledCount),
          }),
        ),
      }),
      drafts: Object.assign(new TeacherDraftListDto(), {
        total: draftRows[0] ? Number(draftRows[0].total) : 0,
        items: draftRows.map((row) =>
          Object.assign(new TeacherDraftItemDto(), {
            assignmentId: row.assignmentId,
            title: row.title,
            deliveryId: row.deliveryId,
            deliveryLabel: row.deliveryLabel,
            courseTitle: row.courseTitle,
            createdAt: row.createdAt.toISOString(),
          }),
        ),
      }),
    });
  }
}
