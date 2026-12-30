import { toCourseThumbnail } from '../../curriculum/courses/course-thumbnail.mapper.js';
import { isLate } from '../../assignments/assignment-student-rules.js';
import type {
  TeacherAssignmentRow,
  TeacherDeliveryRow,
  TeacherDraftRow,
  TeacherStudentAttentionRow,
  TeacherToGradeAssignmentRow,
  TeacherToGradeRow,
} from '../dashboard.types.js';
import type {
  TeacherAssignmentListDto,
  TeacherDraftListDto,
} from '../dto/teacher-assignments-response.dto.js';
import type { TeacherDeliveryResponseDto } from '../dto/teacher-delivery-response.dto.js';
import type { TeacherStudentsAttentionResponseDto } from '../dto/teacher-students-attention-response.dto.js';
import type { TeacherToGradeResponseDto } from '../dto/teacher-to-grade-response.dto.js';

export function toTeacherDeliveryResponse(row: TeacherDeliveryRow): TeacherDeliveryResponseDto {
  return {
    deliveryId: row.deliveryId,
    label: row.label,
    academicYear: row.academicYear,
    courseId: row.courseId,
    courseTitle: row.courseTitle,
    courseThumbnail: toCourseThumbnail(row),
    schoolId: row.schoolId,
    schoolName: row.schoolName,
    enrolledStudents: Number(row.enrolledStudents),
    averageProgressPercent: row.averageProgressPercent,
    ungradedSubmissions: Number(row.ungradedSubmissions),
    releasedLessons: Number(row.releasedLessons),
    totalLessons: Number(row.totalLessons),
    releaseNudge: row.releaseNudge,
    subscriptionActive: row.subscriptionActive,
    subscriptionEndsOn: row.subscriptionEndsOn,
  };
}

/** Lateness uses the due-date snapshot saved on the submission, not the assignment's current due date. */
export function toTeacherToGradeResponse(
  rows: TeacherToGradeRow[],
  assignmentRows: TeacherToGradeAssignmentRow[],
  now: Date,
): TeacherToGradeResponseDto {
  return {
    total: listTotal(rows),
    items: rows.map((row) => ({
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
    })),
    assignments: assignmentRows.map((row) => ({
      assignmentId: row.assignmentId,
      assignmentTitle: row.assignmentTitle,
      deliveryId: row.deliveryId,
      deliveryLabel: row.deliveryLabel,
      courseTitle: row.courseTitle,
      waitingCount: Number(row.waitingCount),
      oldestSubmittedAt: row.oldestSubmittedAt.toISOString(),
    })),
  };
}

export function toTeacherAssignmentList(rows: TeacherAssignmentRow[]): TeacherAssignmentListDto {
  return {
    total: listTotal(rows),
    items: rows.map((row) => ({
      assignmentId: row.assignmentId,
      title: row.title,
      deliveryId: row.deliveryId,
      deliveryLabel: row.deliveryLabel,
      courseTitle: row.courseTitle,
      dueAt: row.dueAt.toISOString(),
      submittedCount: Number(row.submittedCount),
      enrolledCount: Number(row.enrolledCount),
    })),
  };
}

export function toTeacherDraftList(rows: TeacherDraftRow[]): TeacherDraftListDto {
  return {
    total: listTotal(rows),
    items: rows.map((row) => ({
      assignmentId: row.assignmentId,
      title: row.title,
      deliveryId: row.deliveryId,
      deliveryLabel: row.deliveryLabel,
      courseTitle: row.courseTitle,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

export function toTeacherStudentsAttentionResponse(
  rows: TeacherStudentAttentionRow[],
): TeacherStudentsAttentionResponseDto {
  return {
    total: listTotal(rows),
    items: rows.map((row) => ({
      studentId: row.studentId,
      studentName: row.studentName,
      deliveryId: row.deliveryId,
      deliveryLabel: row.deliveryLabel,
      courseTitle: row.courseTitle,
      reason: row.reason,
      lastActivityAt: row.lastActivityAt?.toISOString() ?? null,
      overdueCount: row.overdueCount === null ? null : Number(row.overdueCount),
    })),
  };
}

/** Capped lists carry the uncapped count on every row (COUNT(*) OVER ()). */
function listTotal(rows: { total: bigint }[]): number {
  return rows[0] ? Number(rows[0].total) : 0;
}
