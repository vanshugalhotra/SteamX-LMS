import type {
  DeliveryGradesCell,
  Grade,
  StudentAssignmentProgress,
} from '@/features/deliveries/model/types';
import { formatPercent } from '@/features/teacher/assignments/model/roster';

/** "A- · 80%". */
export function gradeLabel({ letter, percent }: Pick<Grade, 'letter' | 'percent'>) {
  return `${letter} · ${formatPercent(percent)}`;
}

/** What one cell of a grade table says. `cell` is undefined when the work does not count for the student. */
export function cellLabel(cell: DeliveryGradesCell | undefined) {
  if (!cell) return '—';
  if (cell.grade) return gradeLabel(cell.grade);
  if (cell.state !== 'NOT_SUBMITTED') return 'To grade';
  return cell.isMissing ? 'Missing' : 'Not submitted';
}

/**
 * The grade on a card that may be handed to the student. A quiz score stays off it until the
 * student can see it in the app.
 */
export function cardGradeLabel(assignment: StudentAssignmentProgress) {
  const { gradePercent, letter } = assignment;
  if (gradePercent !== null && letter !== null) {
    return assignment.gradeOpenToStudent
      ? gradeLabel({ letter, percent: gradePercent })
      : 'Available after the due date';
  }
  if (assignment.status !== 'NOT_SUBMITTED') return 'Not graded yet';
  return assignment.isOverdue ? 'Missing' : 'Not submitted';
}

/** Soonest due date first. Assignments without one come last. */
export function sortByDueDate<T extends { dueAt: string | null }>(assignments: T[]) {
  const time = ({ dueAt }: T) =>
    dueAt === null ? Number.MAX_SAFE_INTEGER : new Date(dueAt).getTime();
  return [...assignments].sort((a, b) => time(a) - time(b));
}

/** Splits wide tables, so each part fits the width of the paper. */
export function splitColumns<T>(columns: T[], size: number): T[][] {
  const parts: T[][] = [];
  for (let start = 0; start < columns.length; start += size) {
    parts.push(columns.slice(start, start + size));
  }
  return parts;
}
