import type { FilterOption } from '@/components/list/ListToolbar';
import type { Delivery } from '@/features/deliveries/model/types';
import type { ErrorOverrides } from '@/lib/api-errors';
import type { DeliveryAssignmentStatusFilter } from './model/types';

export const TEACHER_ASSIGNMENT_PAGE_SIZE = 20;

export const TEACHER_ASSIGNMENT_STATUS_FILTERS: FilterOption<DeliveryAssignmentStatusFilter>[] = [
  { value: 'ALL', label: 'All' },
  { value: 'PUBLISHED', label: 'Open' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'UNPUBLISHED', label: 'Closed' },
];

export const ASSIGNMENT_ERRORS: ErrorOverrides = {
  ASSIGNMENT_DUE_DATE_REQUIRED: 'A due date is required before publishing this assignment.',
  ASSIGNMENT_BLUEPRINT_INVALID: "This assignment isn't finished. Complete every question first.",
  ASSIGNMENT_LESSON_NOT_STUDENT_FACING: 'This assignment is attached to a teacher-only lesson.',
  DELIVERY_NOT_ACTIVE: 'This delivery is inactive and cannot change assignment status.',
  SUBSCRIPTION_EXPIRED: 'This delivery subscription is expired.',
  ASSIGNMENT_HAS_SUBMISSIONS: 'Assignments with submissions cannot be deleted.',
  ASSIGNMENT_UNPUBLISHED_FROM_DRAFT: 'A draft assignment cannot be unpublished.',
  CONFLICT: 'The assignment changed concurrently. Refresh and try again.',
};

/** Why the backend would refuse writes for this delivery. Null while it is still loading. */
export function getDeliveryWriteBlocker(delivery: Delivery | undefined) {
  if (!delivery) return null;
  if (delivery.status !== 'ACTIVE') return 'This delivery is inactive, so changes are disabled.';
  if (!delivery.subscriptionActive) {
    return 'The course subscription is inactive, so changes are disabled.';
  }
  return null;
}
