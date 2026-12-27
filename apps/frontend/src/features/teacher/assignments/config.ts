import type { FilterOption } from '@/components/list/ListToolbar';
import type { ErrorOverrides } from '@/lib/api-errors';
import type { DeliveryAssignmentSort, DeliveryAssignmentStatus } from './model/types';

export const TEACHER_ASSIGNMENT_PAGE_SIZE = 20;

export const ASSIGNMENT_STATUS = {
  PUBLISHED: { label: 'Open', variant: 'success' },
  DRAFT: { label: 'Draft', variant: 'warning' },
  UNPUBLISHED: { label: 'Hidden', variant: 'neutral' },
} as const satisfies Record<DeliveryAssignmentStatus, { label: string; variant: string }>;

export type AssignmentView = 'ALL' | 'TO_GRADE' | DeliveryAssignmentStatus;

export const ASSIGNMENT_VIEWS: FilterOption<AssignmentView>[] = [
  { value: 'ALL', label: 'All' },
  { value: 'TO_GRADE', label: 'To grade' },
  { value: 'PUBLISHED', label: 'Open' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'UNPUBLISHED', label: 'Hidden' },
];

export const ASSIGNMENT_SORTS: { value: DeliveryAssignmentSort; label: string }[] = [
  { value: 'updated', label: 'Recently updated' },
  { value: 'due', label: 'Due date' },
];

export const ASSIGNMENT_ERRORS: ErrorOverrides = {
  ASSIGNMENT_DUE_DATE_REQUIRED: 'Open assignments need a due date.',
  ASSIGNMENT_LESSON_NOT_STUDENT_FACING: 'This assignment is attached to a teacher-only lesson.',
  CONFLICT: 'The assignment was changed by someone else. Refresh and try again.',
};
