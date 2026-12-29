/** Turns one course's assignments and grades into the rows of the Grades page. */
import { findAssignmentAnchor } from './assignment-anchor';
import { getAssignmentStatus, type AssignmentGroup } from './assignment-status';
import type { StudentGradeHistory } from '../queries';
import type { StudentAssignmentGradeRecord, StudentAssignmentSummary } from './types';

export interface StudentGradeRow {
  assignment: StudentAssignmentSummary;
  /** Feedback and graded date. Missing while there is no grade the student may see. */
  result: StudentAssignmentGradeRecord['grade'] | undefined;
  moduleTitle: string | undefined;
}

const GROUP_ORDER: AssignmentGroup[] = ['GRADED', 'SUBMITTED', 'TO_DO'];

const timeOf = (date: string | null | undefined) => (date ? new Date(date).getTime() : 0);

/** All work: graded, then submitted (both latest first), then work to do by due date. */
export function getGradeRows({
  assignments,
  grades,
  outline,
}: StudentGradeHistory): StudentGradeRow[] {
  const results = new Map(grades.items.map(({ assignmentId, grade }) => [assignmentId, grade]));
  return assignments
    .map((assignment) => {
      const { group } = getAssignmentStatus(assignment);
      const result = results.get(assignment.id);
      return {
        assignment,
        result,
        moduleTitle: findAssignmentAnchor(outline.modules, assignment).module?.title,
        order: GROUP_ORDER.indexOf(group),
        // The API sends the earliest due date first, so work to do keeps its order.
        time: group === 'TO_DO' ? 0 : timeOf(result?.gradedAt ?? assignment.submittedAt),
      };
    })
    .toSorted((a, b) => a.order - b.order || b.time - a.time);
}
