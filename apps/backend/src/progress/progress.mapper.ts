import { averagePercent, gradeFromPercent } from '../grading/grade-scale.js';
import {
  isLate,
  submissionState,
} from '../learning/assignments/student-assignments/assignment-student-rules.js';
import type {
  ProgressAssignmentCountRecord,
  ProgressAssignmentRecord,
  ProgressLessonCountRecord,
  ProgressLessonRecord,
  ProgressStudentRecord,
} from './progress.repository.js';
import type {
  ProgressAssignmentDto,
  ProgressStudentDetailDto,
  ProgressStudentSummaryDto,
} from './dto/progress-response.dto.js';

/** Maps explicitly selected progress rows to the teacher-safe response fields. */
export function toProgressStudentSummary(
  student: ProgressStudentRecord,
  lessons: ProgressLessonCountRecord | undefined,
  assignments: ProgressAssignmentCountRecord | undefined,
): ProgressStudentSummaryDto {
  const averageGradePercent = averagePercent(assignments?.gradePercents ?? []);
  return {
    id: student.id,
    name: student.name,
    steamxId: student.steamxId,
    classSection: { className: student.className, sectionName: student.sectionName },
    lessonsCompleted: lessons?.lessonsCompleted ?? 0,
    lessonsTotal: lessons?.lessonsTotal ?? 0,
    assignments: {
      notSubmitted: assignments?.notSubmitted ?? 0,
      submitted: assignments?.submitted ?? 0,
      graded: assignments?.graded ?? 0,
    },
    averageGradePercent,
    averageGradeLevel:
      averageGradePercent === null ? null : gradeFromPercent(averageGradePercent).level,
  };
}

/** Maps a student's released lessons and published assignments without grading detail. */
export function toProgressStudentDetail(
  student: ProgressStudentRecord,
  lessons: ProgressLessonRecord[],
  assignments: ProgressAssignmentRecord[],
  now: Date,
): ProgressStudentDetailDto {
  return {
    id: student.id,
    name: student.name,
    steamxId: student.steamxId,
    classSection: { className: student.className, sectionName: student.sectionName },
    lessons: lessons.map((lesson) => ({
      moduleTitle: lesson.moduleTitle,
      lessonTitle: lesson.lessonTitle,
      completed: lesson.completedAt !== null,
      completedAt: lesson.completedAt?.toISOString() ?? null,
    })),
    assignments: assignments.map((assignment): ProgressAssignmentDto => {
      const submission =
        assignment.status === null
          ? null
          : {
              status: assignment.status,
              submittedAt: requireSubmittedAt(assignment.submittedAt),
              dueAtAtSubmission: assignment.dueAtAtSubmission,
            };
      const gradePercent = assignment.gradePercent;
      return {
        id: assignment.id,
        title: assignment.title,
        dueAt: assignment.dueAt?.toISOString() ?? null,
        status: submissionState(submission),
        isLate: isLate(submission, assignment.dueAt, now),
        isOverdue: submission === null && assignment.dueAt !== null && now > assignment.dueAt,
        submittedAt: submission?.submittedAt.toISOString() ?? null,
        gradePercent,
        level: gradePercent === null ? null : gradeFromPercent(gradePercent).level,
      };
    }),
  };
}

function requireSubmittedAt(submittedAt: Date | null): Date {
  if (submittedAt === null) {
    throw new Error('Expected a submitted timestamp for a student assignment.');
  }
  return submittedAt;
}
