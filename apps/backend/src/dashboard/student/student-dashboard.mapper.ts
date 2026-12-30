import { toCourseThumbnail } from '../../curriculum/courses/course-thumbnail.mapper.js';
import { gradeFromPercent } from '../../grading/grade-scale.js';
import { FEEDBACK_PREVIEW_CHARS } from '../dashboard.constants.js';
import type {
  StudentAssignmentRow,
  StudentCourseRow,
  StudentRecentGradeRow,
} from '../dashboard.types.js';
import type { StudentAssignmentsResponseDto } from '../dto/student-assignments-response.dto.js';
import {
  type StudentCourseResponseDto,
  StudentCourseState,
} from '../dto/student-course-response.dto.js';
import type { StudentRecentGradesResponseDto } from '../dto/student-recent-grades-response.dto.js';

/** Ended access hides progress; an incomplete course never rounds up to 100%. */
export function toStudentCourseResponse(row: StudentCourseRow): StudentCourseResponseDto {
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

  return {
    deliveryId: row.deliveryId,
    deliveryLabel: row.deliveryLabel,
    courseId: row.courseId,
    courseTitle: row.courseTitle,
    courseThumbnail: toCourseThumbnail(row),
    state,
    completedLessons: canShowProgress ? completedLessons : 0,
    releasedLessons: canShowProgress ? releasedLessons : 0,
    progressPercent,
    nextLesson,
    assignmentsToDo: Number(row.assignmentsToDo),
    nextDueAt: row.nextDueAt?.toISOString() ?? null,
  };
}

export function toStudentAssignmentsResponse(
  rows: StudentAssignmentRow[],
): StudentAssignmentsResponseDto {
  return {
    total: rows[0] ? Number(rows[0].total) : 0,
    items: rows.map((row) => ({
      assignmentId: row.assignmentId,
      title: row.title,
      deliveryId: row.deliveryId,
      deliveryLabel: row.deliveryLabel,
      courseTitle: row.courseTitle,
      dueAt: row.dueAt.toISOString(),
      status: row.status,
      moduleId: row.moduleId,
      lessonId: row.lessonId,
    })),
  };
}

export function toStudentRecentGradesResponse(
  rows: StudentRecentGradeRow[],
): StudentRecentGradesResponseDto {
  return {
    items: rows.map((row) => {
      const { level, letter } = gradeFromPercent(row.gradePercent);
      return {
        submissionId: row.submissionId,
        assignmentId: row.assignmentId,
        assignmentTitle: row.assignmentTitle,
        deliveryId: row.deliveryId,
        courseTitle: row.courseTitle,
        gradePercent: row.gradePercent,
        level,
        letter,
        feedbackPreview: feedbackPreview(row.overallFeedback),
        gradedAt: row.gradedAt.toISOString(),
        isAutoGraded: row.isAutoGraded,
      };
    }),
  };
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
