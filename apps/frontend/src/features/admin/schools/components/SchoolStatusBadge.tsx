import { StatusBadge } from '@/components/ui/badge';
import type { SchoolStatus } from '../model/types';

export function SchoolStatusBadge({
  status,
  className,
}: {
  status: SchoolStatus;
  className?: string;
}) {
  return <StatusBadge status={status === 'ACTIVE' ? 'Active' : 'Inactive'} className={className} />;
}
