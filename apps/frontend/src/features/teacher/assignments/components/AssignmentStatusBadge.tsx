import { Badge } from '@/components/ui/badge';
import { ASSIGNMENT_STATUS } from '../config';
import type { DeliveryAssignmentStatus } from '../model/types';

export function AssignmentStatusBadge({ status }: { status: DeliveryAssignmentStatus }) {
  const { label, variant } = ASSIGNMENT_STATUS[status];
  return <Badge variant={variant}>{label}</Badge>;
}
