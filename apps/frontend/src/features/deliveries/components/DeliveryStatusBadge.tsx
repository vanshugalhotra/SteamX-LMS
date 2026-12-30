import { Badge } from '@/components/ui/badge';
import { getDeliveryStatus } from '../model/status';
import type { Delivery } from '../model/types';

export function DeliveryStatusBadge(props: Pick<Delivery, 'status' | 'subscriptionActive'>) {
  const { label, variant } = getDeliveryStatus(props);
  return (
    <Badge dot variant={variant}>
      {label}
    </Badge>
  );
}
