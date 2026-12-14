import type { FilterOption } from '@/components/list/ListToolbar';
import type { DeliveryAssignmentStatusFilter } from './model/types';

export const TEACHER_ASSIGNMENT_PAGE_SIZE = 20;

export const TEACHER_ASSIGNMENT_STATUS_FILTERS: FilterOption<DeliveryAssignmentStatusFilter>[] = [
  { value: 'ALL', label: 'All' },
  { value: 'PUBLISHED', label: 'Open' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'UNPUBLISHED', label: 'Closed' },
];
