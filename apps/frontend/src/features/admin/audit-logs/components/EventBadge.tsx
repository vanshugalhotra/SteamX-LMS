import { Badge } from '@/components/ui/badge';
import { EVENTS } from '../config/audit-events';
import type { AuditEvent } from '../model/types';

export function EventBadge({ event }: { event: AuditEvent }) {
  const { label, icon: Icon, variant } = EVENTS[event];
  return (
    <Badge variant={variant}>
      <Icon className="size-3" strokeWidth={2} aria-hidden="true" />
      {label}
    </Badge>
  );
}
