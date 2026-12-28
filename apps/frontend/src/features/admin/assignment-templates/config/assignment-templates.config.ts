import type {
  AssignmentTemplateSort,
  AssignmentTemplateStatusFilter,
} from '@/features/assignments/model/types';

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

/** The backend sorts each key in its natural direction. */
export const ASSIGNMENT_TEMPLATE_SORT_OPTIONS: { value: AssignmentTemplateSort; label: string }[] =
  [
    { value: 'updated', label: 'Recently updated' },
    { value: 'title', label: 'Title (A to Z)' },
    { value: 'created', label: 'Newest first' },
  ];
