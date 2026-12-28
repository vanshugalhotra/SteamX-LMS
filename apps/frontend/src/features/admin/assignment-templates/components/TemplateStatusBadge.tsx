import { StatusBadge } from '@/components/ui/badge';
import type { AssignmentTemplateStatus } from '@/features/assignments/model/types';

const LABELS = { DRAFT: 'Draft', ACTIVE: 'Active', ARCHIVED: 'Archived' } as const;

export function TemplateStatusBadge({ status }: { status: AssignmentTemplateStatus }) {
  return <StatusBadge status={LABELS[status]} />;
}
