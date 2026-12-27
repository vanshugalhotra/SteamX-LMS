/** Turns one course's assignments and grades into the rows of the Grades page. */
import { findAssignmentAnchor } from './assignment-anchor';
import type { StudentGradeHistory } from '../queries';
import type { StudentAssignmentGradeRecord, StudentAssignmentSummary } from './types';

export interface StudentGradeRow {
  assignment: StudentAssignmentSummary;
  /** Feedback and graded date. Missing while there is no grade the student may see. */
  result: StudentAssignmentGradeRecord['grade'] | undefined;
}

interface StudentGradeGroup {
  id: string;
  title: string;
  rows: StudentGradeRow[];
}

/** Rows by module, in course order. Work without a module comes last. */
export function groupGradeRows({
  assignments,
  grades,
  outline,
}: StudentGradeHistory): StudentGradeGroup[] {
  const results = new Map(grades.items.map(({ assignmentId, grade }) => [assignmentId, grade]));
  const rows = assignments.map((assignment) => ({
    assignment,
    result: results.get(assignment.id),
    moduleId: findAssignmentAnchor(outline.modules, assignment).module?.id,
  }));
  return [...outline.modules, { id: undefined, title: 'Other assignments' }]
    .map(({ id, title }) => ({
      id: id ?? 'other',
      title,
      rows: rows.filter(({ moduleId }) => moduleId === id),
    }))
    .filter((group) => group.rows.length > 0);
}
