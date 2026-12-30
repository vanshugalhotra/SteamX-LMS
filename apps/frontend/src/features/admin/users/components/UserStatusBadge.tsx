import { StatusBadge } from '@/components/ui/badge';
import type { UserStatus } from '../model/types';

export function UserStatusBadge({ status }: { status: UserStatus }) {
  return <StatusBadge status={status === 'ACTIVE' ? 'Active' : 'Inactive'} />;
}
