import { StatusBadge, type Status } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const STATUSES: readonly Status[] = [
  'Active',
  'Inactive',
  'Draft',
  'Archived',
  'Published',
  'Expired',
];

/** One old or new value. A status gets the same badge as on every other page. */
export function AuditValue({
  field,
  value,
  className,
}: {
  field: string;
  value: string;
  className?: string;
}) {
  const status = field === 'status' && STATUSES.find((word) => word === value);
  if (status) return <StatusBadge status={status} />;
  return <span className={cn('min-w-0', className)}>{value}</span>;
}
