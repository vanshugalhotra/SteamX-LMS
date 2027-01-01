/** Builds the grade table of a delivery: one row per student, one column per assignment. */
import {
  isLate,
  STUDENT_SUBMISSION_STATE,
  submissionState,
} from '../../assignments/assignment-student-rules.js';
import { countsForStudent } from '../../entitlement/learning-visibility.js';
import { averagePercent, gradeFromPercent } from '../../grading/grade-scale.js';
import type {
  GradesAssignmentRecord,
  GradesStudentRecord,
  GradesSubmissionRecord,
} from './delivery-grades.repository.js';
import type {
  DeliveryGradesCellDto,
  DeliveryGradesResponseDto,
  DeliveryGradesStudentDto,
} from './dto/delivery-grades-response.dto.js';

function averageGrade(percents: number[]) {
  const percent = averagePercent(percents);
  return percent === null ? null : gradeFromPercent(percent);
}

const gradePercents = (items: { grade: { percent: number } | null }[]) =>
  items.flatMap(({ grade }) => (grade ? [grade.percent] : []));

function toCell(
  assignment: GradesAssignmentRecord,
  submission: GradesSubmissionRecord | undefined,
  now: Date,
): DeliveryGradesCellDto {
  const state = submissionState(submission ?? null);
  const late = isLate(submission ?? null, assignment.dueAt, now);
  const submitted = state !== STUDENT_SUBMISSION_STATE.NOT_SUBMITTED;
  const percent = submission?.gradePercent ?? null;
  return {
    assignmentId: assignment.id,
    state,
    isLate: submitted && late,
    isMissing: !submitted && late,
    grade: percent === null ? null : gradeFromPercent(percent),
  };
}

/** Maps every student, so the averages do not depend on the page; the caller slices `items`. */
export function toDeliveryGrades(
  students: GradesStudentRecord[],
  assignments: GradesAssignmentRecord[],
  submissions: GradesSubmissionRecord[],
  now: Date,
): Pick<DeliveryGradesResponseDto, 'items' | 'assignments' | 'classAverage'> {
  const submissionsByKey = new Map(
    submissions.map((item) => [`${item.studentId}:${item.assignmentId}`, item]),
  );
  const cellsByAssignment = new Map<string, DeliveryGradesCellDto[]>(
    assignments.map(({ id }) => [id, []]),
  );

  const items = students.map((student): DeliveryGradesStudentDto => {
    const cells = assignments.flatMap((assignment) => {
      const submission = submissionsByKey.get(`${student.id}:${assignment.id}`);
      if (!countsForStudent(assignment, submission)) return [];
      const cell = toCell(assignment, submission, now);
      cellsByAssignment.get(assignment.id)!.push(cell);
      return [cell];
    });
    const percents = gradePercents(cells);
    return {
      id: student.id,
      name: student.name,
      steamxId: student.steamxId,
      classSection: { className: student.className, sectionName: student.sectionName },
      average: averageGrade(percents),
      gradedCount: percents.length,
      missingCount: cells.filter(({ isMissing }) => isMissing).length,
      cells,
    };
  });

  return {
    items,
    // A hidden assignment stays only while it has a grade to show.
    assignments: assignments
      .filter(({ id, visible }) => visible || cellsByAssignment.get(id)!.length > 0)
      .map(({ id, title, dueAt }) => ({
        id,
        title,
        dueAt: dueAt?.toISOString() ?? null,
        average: averageGrade(gradePercents(cellsByAssignment.get(id)!)),
      })),
    classAverage: averageGrade(items.flatMap(({ average }) => (average ? [average.percent] : []))),
  };
}
