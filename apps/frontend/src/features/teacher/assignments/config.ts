import type { FilterOption } from '@/components/list/ListToolbar';
import type { DeliveryAssignmentStatusFilter } from './model/types';

export const TEACHER_ASSIGNMENT_PAGE_SIZE = 20;

export const TEACHER_ASSIGNMENT_STATUS_FILTERS: FilterOption<DeliveryAssignmentStatusFilter>[] = [
  { value: 'ALL', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'UNPUBLISHED', label: 'Unpublished' },
  { value: 'PUBLISHED', label: 'Published' },
];
