import type { AssignmentTemplateStatusFilter } from '../model/types';

export const ASSIGNMENT_TEMPLATES_PAGE_SIZE = 10;

export const ASSIGNMENT_TEMPLATE_STATUS_FILTERS: {
  value: AssignmentTemplateStatusFilter;
  label: string;
}[] = [
  { value: 'ALL', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'ARCHIVED', label: 'Archived' },
];
