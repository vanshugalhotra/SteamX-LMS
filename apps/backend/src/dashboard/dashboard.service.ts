import { Injectable } from '@nestjs/common';
import { VIDEO_PROCESSING_TIMEOUT_MINUTES } from '../config/app-constants.js';
import { isLate } from '../learning/assignments/student-assignments/assignment-student-rules.js';
import {
  DUE_SOON_DAYS,
  FEEDBACK_PREVIEW_CHARS,
  INACTIVITY_DAYS,
  OVERDUE_LOOKBACK_DAYS,
} from './dashboard.constants.js';
import { CourseEntitlementService } from '../entitlement/course-entitlement.service.js';
import { DashboardRepository } from './dashboard.repository.js';
import type {
  StudentAssignmentRow,
  StudentCourseRow,
  StudentRecentGradeRow,
  TeacherAssignmentRow,
} from './dashboard.types.js';
import type { TeacherStudentAttentionRow } from './dashboard.types.js';
import { gradeFromPercent } from '../grading/grade-scale.js';
import { AdminAttentionResponseDto } from './dto/admin-attention-response.dto.js';
import { AdminSummaryResponseDto } from './dto/admin-summary-response.dto.js';
import {
  TeacherAssignmentItemDto,
  TeacherAssignmentListDto,
  TeacherAssignmentsResponseDto,
  TeacherDraftItemDto,
  TeacherDraftListDto,
} from './dto/teacher-assignments-response.dto.js';
import { TeacherDeliveryResponseDto } from './dto/teacher-delivery-response.dto.js';
import { StudentCourseResponseDto, StudentCourseState } from './dto/student-course-response.dto.js';
import {
  StudentAssignmentItemDto,
  StudentAssignmentsResponseDto,
} from './dto/student-assignments-response.dto.js';
import {
  StudentRecentGradeItemDto,
  StudentRecentGradesResponseDto,
} from './dto/student-recent-grades-response.dto.js';
import {
  TeacherStudentAttentionItemDto,
  TeacherStudentsAttentionResponseDto,
} from './dto/teacher-students-attention-response.dto.js';
import {
  TeacherToGradeItemDto,
  TeacherToGradeResponseDto,
} from './dto/teacher-to-grade-response.dto.js';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

@Injectable()
export class DashboardService {
  constructor(
    private readonly dashboard: DashboardRepository,
    private readonly courseEntitlement: CourseEntitlementService,
  ) {}

  async getAdminSummary(): Promise<AdminSummaryResponseDto> {
    const today = await this.courseEntitlement.businessToday();
    const summary = await this.dashboard.getAdminSummary(today);
    return Object.assign(new AdminSummaryResponseDto(), summary);
  }

  async getAdminAttention(): Promise<AdminAttentionResponseDto> {
    const today = await this.courseEntitlement.businessToday();
    const videoProcessingTimeoutMinutes = VIDEO_PROCESSING_TIMEOUT_MINUTES;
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
    const today = await this.courseEntitlement.businessToday();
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

  async getStudentCourses(
    studentId: string,
    schoolId: string,
  ): Promise<StudentCourseResponseDto[]> {
    const rows = await this.dashboard.findStudentCourses(studentId, schoolId);
    return rows.map(toStudentCourseResponse);
  }

  async getStudentAssignments(
    studentId: string,
    schoolId: string,
  ): Promise<StudentAssignmentsResponseDto> {
    const now = new Date();
    const rows = await this.dashboard.findStudentAssignments(
      studentId,
      schoolId,
      now,
      addDays(now, DUE_SOON_DAYS),
    );
    return Object.assign(new StudentAssignmentsResponseDto(), {
      total: rows[0] ? Number(rows[0].total) : 0,
      items: rows.map(toStudentAssignmentItem),
    });
  }

  async getStudentRecentGrades(
    studentId: string,
    schoolId: string,
  ): Promise<StudentRecentGradesResponseDto> {
    const rows = await this.dashboard.findStudentRecentGrades(studentId, schoolId);
    return Object.assign(new StudentRecentGradesResponseDto(), {
      items: rows.map(toStudentRecentGradeItem),
    });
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
          isLate: isSubmittedWorkLate(row.submittedAt, row.dueAtAtSubmission, now),
        }),
      ),
    });
  }

  async getTeacherAssignments(
    teacherId: string,
    schoolId: string,
  ): Promise<TeacherAssignmentsResponseDto> {
    const now = new Date();
    const dueSoonEnd = addDays(now, DUE_SOON_DAYS);
    const overdueStart = addDays(now, -OVERDUE_LOOKBACK_DAYS);
    const [dueSoonRows, overdueRows, draftRows] = await Promise.all([
      this.dashboard.getTeacherDueSoon(teacherId, schoolId, now, dueSoonEnd),
      this.dashboard.getTeacherOverdue(teacherId, schoolId, now, overdueStart),
      this.dashboard.getTeacherDrafts(teacherId, schoolId),
    ]);

    return Object.assign(new TeacherAssignmentsResponseDto(), {
      dueSoon: toTeacherAssignmentList(dueSoonRows),
      overdue: toTeacherAssignmentList(overdueRows),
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

  async getTeacherStudentsAttention(
    teacherId: string,
    schoolId: string,
  ): Promise<TeacherStudentsAttentionResponseDto> {
    const now = new Date();
    const inactivityCutoff = addDays(now, -INACTIVITY_DAYS);
    const rows = await this.dashboard.getTeacherStudentsAttention(
      teacherId,
      schoolId,
      now,
      inactivityCutoff,
    );
    return Object.assign(new TeacherStudentsAttentionResponseDto(), {
      total: rows[0] ? Number(rows[0].total) : 0,
      items: rows.map(toTeacherStudentAttentionItem),
    });
  }
}

function toStudentCourseResponse(row: StudentCourseRow): StudentCourseResponseDto {
  const completedLessons = Number(row.completedLessons);
  const releasedLessons = Number(row.releasedLessons);
  const state = !row.hasAccess
    ? StudentCourseState.ACCESS_ENDED
    : releasedLessons === 0
      ? StudentCourseState.NOTHING_RELEASED
      : completedLessons === releasedLessons
        ? StudentCourseState.UP_TO_DATE
        : StudentCourseState.IN_PROGRESS;
  const canShowProgress = row.hasAccess;
  const progressPercent =
    state === StudentCourseState.UP_TO_DATE
      ? 100
      : state === StudentCourseState.IN_PROGRESS
        ? Math.min(Math.round((completedLessons / releasedLessons) * 100), 99)
        : 0;
  const nextLesson =
    state === StudentCourseState.IN_PROGRESS &&
    row.nextLessonId !== null &&
    row.nextModuleId !== null &&
    row.nextLessonTitle !== null &&
    row.nextModuleTitle !== null
      ? {
          lessonId: row.nextLessonId,
          moduleId: row.nextModuleId,
          title: row.nextLessonTitle,
          moduleTitle: row.nextModuleTitle,
        }
      : null;

  return Object.assign(new StudentCourseResponseDto(), {
    deliveryId: row.deliveryId,
    deliveryLabel: row.deliveryLabel,
    courseId: row.courseId,
    courseTitle: row.courseTitle,
    state,
    completedLessons: canShowProgress ? completedLessons : 0,
    releasedLessons: canShowProgress ? releasedLessons : 0,
    progressPercent,
    nextLesson,
  });
}

function toStudentAssignmentItem(row: StudentAssignmentRow): StudentAssignmentItemDto {
  return Object.assign(new StudentAssignmentItemDto(), {
    assignmentId: row.assignmentId,
    title: row.title,
    deliveryId: row.deliveryId,
    deliveryLabel: row.deliveryLabel,
    courseTitle: row.courseTitle,
    dueAt: row.dueAt.toISOString(),
    status: row.status,
    moduleId: row.moduleId,
    lessonId: row.lessonId,
  });
}

function toStudentRecentGradeItem(row: StudentRecentGradeRow): StudentRecentGradeItemDto {
  return Object.assign(new StudentRecentGradeItemDto(), {
    submissionId: row.submissionId,
    assignmentId: row.assignmentId,
    assignmentTitle: row.assignmentTitle,
    deliveryId: row.deliveryId,
    courseTitle: row.courseTitle,
    gradePercent: row.gradePercent,
    level: gradeFromPercent(row.gradePercent).level,
    feedbackPreview: feedbackPreview(row.overallFeedback),
    gradedAt: row.gradedAt.toISOString(),
    isAutoGraded: row.isAutoGraded,
  });
}

export function feedbackPreview(feedback: string | null): string | null {
  const trimmed = feedback?.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.length <= FEEDBACK_PREVIEW_CHARS) {
    return trimmed;
  }
  return `${trimmed.slice(0, FEEDBACK_PREVIEW_CHARS).trimEnd()}…`;
}

function toTeacherAssignmentList(rows: TeacherAssignmentRow[]): TeacherAssignmentListDto {
  return Object.assign(new TeacherAssignmentListDto(), {
    total: rows[0] ? Number(rows[0].total) : 0,
    items: rows.map((row) =>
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
  });
}

function toTeacherStudentAttentionItem(
  row: TeacherStudentAttentionRow,
): TeacherStudentAttentionItemDto {
  return Object.assign(new TeacherStudentAttentionItemDto(), {
    studentId: row.studentId,
    studentName: row.studentName,
    deliveryId: row.deliveryId,
    deliveryLabel: row.deliveryLabel,
    courseTitle: row.courseTitle,
    reason: row.reason,
    lastActivityAt: row.lastActivityAt?.toISOString() ?? null,
    overdueCount: row.overdueCount === null ? null : Number(row.overdueCount),
  });
}

function isSubmittedWorkLate(
  submittedAt: Date,
  dueAtAtSubmission: Date | null,
  now: Date,
): boolean {
  return isLate({ submittedAt, dueAtAtSubmission }, null, now);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MILLISECONDS_PER_DAY);
}
