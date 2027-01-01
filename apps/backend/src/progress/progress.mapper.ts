import { averagePercent, gradeFromPercent } from '../grading/grade-scale.js';
import { showStudentGrade } from '../entitlement/learning-visibility.js';
import { isLate, submissionState } from '../assignments/assignment-student-rules.js';
import type {
  ProgressAssignmentCountRecord,
  ProgressAssignmentRecord,
  ProgressLessonCountRecord,
  ProgressLessonRecord,
  ProgressStudentPageRecord,
  ProgressStudentRecord,
} from './progress.repository.js';
import type {
  ProgressAssignmentDto,
  ProgressStudentDetailDto,
  ProgressStudentSummaryDto,
} from './dto/progress-response.dto.js';

/** Maps explicitly selected progress rows to the teacher-safe response fields. */
export function toProgressStudentSummary(
  student: ProgressStudentPageRecord,
  lessons: ProgressLessonCountRecord | undefined,
  assignments: ProgressAssignmentCountRecord | undefined,
): ProgressStudentSummaryDto {
  const averageGradePercent = averagePercent(assignments?.gradePercents ?? []);
  return {
    id: student.id,
    name: student.name,
    steamxId: student.steamxId,
    classSection: { className: student.className, sectionName: student.sectionName },
    mustChangePassword: student.mustChangePassword,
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

/** True when the student may see this grade now; staff always can. */
function isGradeOpenToStudent(assignment: ProgressAssignmentRecord, now: Date): boolean {
  return assignment.gradePercent !== null && showStudentGrade(assignment, assignment, now);
}

/** Maps a student's released lessons and counted assignments, and the average for a printed card. */
export function toProgressStudentDetail(
  student: ProgressStudentRecord,
  lessons: ProgressLessonRecord[],
  assignments: ProgressAssignmentRecord[],
  now: Date,
): ProgressStudentDetailDto {
  const openPercents = assignments.flatMap((assignment) =>
    assignment.gradePercent !== null && isGradeOpenToStudent(assignment, now)
      ? [assignment.gradePercent]
      : [],
  );
  const openAverage = averagePercent(openPercents);
  return {
    id: student.id,
    name: student.name,
    steamxId: student.steamxId,
    classSection: { className: student.className, sectionName: student.sectionName },
    openGradeAverage: openAverage === null ? null : gradeFromPercent(openAverage),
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
              submittedAt: assignment.submittedAt,
              dueAtAtSubmission: assignment.dueAtAtSubmission,
            };
      const { gradePercent } = assignment;
      const grade = gradePercent === null ? null : gradeFromPercent(gradePercent);
      return {
        id: assignment.id,
        title: assignment.title,
        dueAt: assignment.dueAt?.toISOString() ?? null,
        submissionId: assignment.submissionId,
        status: submissionState(submission),
        isLate: isLate(submission, assignment.dueAt, now),
        isOverdue: submission === null && assignment.dueAt !== null && now > assignment.dueAt,
        submittedAt: submission?.submittedAt.toISOString() ?? null,
        gradePercent,
        level: grade?.level ?? null,
        letter: grade?.letter ?? null,
        feedback: assignment.feedback,
        gradeOpenToStudent: isGradeOpenToStudent(assignment, now),
      };
    }),
  };
}
