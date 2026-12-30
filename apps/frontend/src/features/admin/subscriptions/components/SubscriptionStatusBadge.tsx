import { Badge, StatusBadge } from '@/components/ui/badge';
import type { SubscriptionStatus } from '../model/types';

export function SubscriptionStatusBadge({ status }: { status: SubscriptionStatus }) {
  if (status === 'UPCOMING') {
    return (
      <Badge dot variant="info">
        Upcoming
      </Badge>
    );
  }
  return <StatusBadge status={status === 'ACTIVE' ? 'Active' : 'Expired'} />;
}
