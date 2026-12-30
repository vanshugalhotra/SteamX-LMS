export type ContentStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';

export const CONTENT_STATUS_PRESENTATION = {
  DRAFT: { label: 'Draft' },
  ACTIVE: { label: 'Published' },
  ARCHIVED: { label: 'Archived' },
} as const satisfies Record<ContentStatus, { label: string }>;
