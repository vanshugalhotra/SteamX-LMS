/** The one place that decides how a student's assignment is called, on every student page. */
import type { Grade } from '@/features/deliveries/model/types';
import { formatPercent } from '@/lib/format-percent';
import { formatDateTime } from '@/lib/date-helper';
import { describeDueDate } from '@/lib/due-date';
import type { StudentAssignmentDetail, StudentAssignmentSummary } from './types';

export type AssignmentGroup = 'TO_DO' | 'SUBMITTED' | 'GRADED';

type StatusSource = Pick<
  StudentAssignmentSummary,
  'submissionState' | 'dueAt' | 'submittedAt' | 'isLate' | 'grade'
>;

interface AssignmentStatus {
  group: AssignmentGroup;
  label: string;
  variant: 'warning' | 'danger' | 'info' | 'success';
  /** One sentence next to the badge: the due date, the submit date or the grade. */
  line: string;
}

/** "A- · 85%". Rounded down: rounding up could show a percent that belongs to the next letter. */
export function formatStudentGrade({ letter, percent }: Pick<Grade, 'letter' | 'percent'>) {
  return `${letter} · ${formatPercent(percent)}`;
}

export function getAssignmentStatus(assignment: StatusSource): AssignmentStatus {
  const { submissionState, dueAt, submittedAt, isLate, grade } = assignment;

  if (submissionState === 'NOT_SUBMITTED') {
    const due = describeDueDate(dueAt);
    return isLate
      ? {
          group: 'TO_DO',
          label: 'Overdue',
          variant: 'danger',
          line: `${due}. You can still submit; it will be marked late.`,
        }
      : { group: 'TO_DO', label: 'To do', variant: 'warning', line: due };
  }

  if (grade) {
    return {
      group: 'GRADED',
      label: 'Graded',
      variant: 'success',
      line: formatStudentGrade(grade),
    };
  }

  const submitted: Pick<AssignmentStatus, 'group' | 'label' | 'variant'> = {
    group: 'SUBMITTED',
    label: isLate ? 'Submitted late' : 'Submitted',
    variant: 'info',
  };
  // A quiz is graded at once, but the API keeps its score hidden until the due date.
  if (submissionState === 'GRADED' && dueAt) {
    return { ...submitted, line: `Score shows after ${formatDateTime(dueAt)}` };
  }
  return { ...submitted, line: submittedAt ? `Submitted ${formatDateTime(submittedAt)}` : '' };
}

export function getAssignmentDetailStatus(detail: StudentAssignmentDetail) {
  const { submission } = detail;
  return getAssignmentStatus({
    submissionState: submission?.state ?? 'NOT_SUBMITTED',
    dueAt: detail.dueAt,
    submittedAt: submission?.submittedAt ?? null,
    isLate: detail.isLate,
    grade: submission?.grade ?? null,
  });
}
