import { Injectable } from '@nestjs/common';
import { CourseEntitlementService } from '../../entitlement/course-entitlement.service.js';
import { DUE_SOON_DAYS, INACTIVITY_DAYS, OVERDUE_LOOKBACK_DAYS } from '../dashboard.constants.js';
import type { TeacherAssignmentsResponseDto } from '../dto/teacher-assignments-response.dto.js';
import type { TeacherDeliveryResponseDto } from '../dto/teacher-delivery-response.dto.js';
import type { TeacherStudentsAttentionResponseDto } from '../dto/teacher-students-attention-response.dto.js';
import type { TeacherToGradeResponseDto } from '../dto/teacher-to-grade-response.dto.js';
import { TeacherDashboardRepository } from './teacher-dashboard.repository.js';
import {
  toTeacherAssignmentList,
  toTeacherDeliveryResponse,
  toTeacherDraftList,
  toTeacherStudentsAttentionResponse,
  toTeacherToGradeResponse,
} from './teacher-dashboard.mapper.js';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

@Injectable()
export class TeacherDashboardService {
  constructor(
    private readonly dashboard: TeacherDashboardRepository,
    private readonly courseEntitlement: CourseEntitlementService,
  ) {}

  async getDeliveries(teacherId: string, schoolId: string): Promise<TeacherDeliveryResponseDto[]> {
    const today = await this.courseEntitlement.businessToday();
    const rows = await this.dashboard.findTeacherDeliveries(teacherId, schoolId, today);
    return rows.map(toTeacherDeliveryResponse);
  }

  async getToGrade(teacherId: string, schoolId: string): Promise<TeacherToGradeResponseDto> {
    const today = await this.courseEntitlement.businessToday();
    const [rows, assignmentRows] = await Promise.all([
      this.dashboard.getTeacherToGrade(teacherId, schoolId, today),
      this.dashboard.getTeacherToGradeAssignments(teacherId, schoolId, today),
    ]);
    return toTeacherToGradeResponse(rows, assignmentRows, new Date());
  }

  async getAssignments(
    teacherId: string,
    schoolId: string,
  ): Promise<TeacherAssignmentsResponseDto> {
    const today = await this.courseEntitlement.businessToday();
    const now = new Date();
    const [dueSoonRows, overdueRows, draftRows] = await Promise.all([
      this.dashboard.getTeacherDueSoon(
        teacherId,
        schoolId,
        today,
        now,
        addDays(now, DUE_SOON_DAYS),
      ),
      this.dashboard.getTeacherOverdue(
        teacherId,
        schoolId,
        today,
        now,
        addDays(now, -OVERDUE_LOOKBACK_DAYS),
      ),
      this.dashboard.getTeacherDrafts(teacherId, schoolId, today),
    ]);
    return {
      dueSoon: toTeacherAssignmentList(dueSoonRows),
      overdue: toTeacherAssignmentList(overdueRows),
      drafts: toTeacherDraftList(draftRows),
    };
  }

  async getStudentsAttention(
    teacherId: string,
    schoolId: string,
  ): Promise<TeacherStudentsAttentionResponseDto> {
    const today = await this.courseEntitlement.businessToday();
    const now = new Date();
    const rows = await this.dashboard.getTeacherStudentsAttention(
      teacherId,
      schoolId,
      today,
      now,
      addDays(now, -INACTIVITY_DAYS),
    );
    return toTeacherStudentsAttentionResponse(rows);
  }
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MILLISECONDS_PER_DAY);
}
