import { Badge } from '@/components/ui/badge';
import type { SchoolStatus } from '../model/types';

export function SchoolStatusBadge({
  status,
  className,
}: {
  status: SchoolStatus;
  className?: string;
}) {
  return status === 'ACTIVE' ? (
    <Badge variant="success" className={className}>
      Active
    </Badge>
  ) : (
    <Badge variant="neutral" className={className}>
      Inactive
    </Badge>
  );
}
