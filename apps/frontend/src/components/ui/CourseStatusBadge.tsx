import { StatusBadge } from '@/components/ui/badge';
import { CONTENT_STATUS_PRESENTATION, type ContentStatus } from '@/lib/content-status';

export function CourseStatusBadge({ status }: { status: ContentStatus }) {
  return <StatusBadge status={CONTENT_STATUS_PRESENTATION[status].label} />;
}
