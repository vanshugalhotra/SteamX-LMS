// Same colours as StatusBadge in components/ui/badge.tsx; keep them aligned.
export type ContentStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';

export const CONTENT_STATUS_PRESENTATION = {
  DRAFT: { label: 'Draft', badgeClassName: 'bg-warning-tint text-warning-ink' },
  ACTIVE: { label: 'Published', badgeClassName: 'bg-success-tint text-success-ink' },
  ARCHIVED: { label: 'Archived', badgeClassName: 'bg-neutral-100 text-neutral-700' },
} satisfies Record<ContentStatus, { label: string; badgeClassName: string }>;
