import { Badge } from '@/components/ui/badge';
import type { UserListItem } from '../model/types';
import { UserStatusBadge } from './UserStatusBadge';

/** Status, plus a badge while the user still has the password an admin or teacher gave them. */
export function UserAccountBadges({ user }: { user: UserListItem }) {
  return (
    <span className="flex flex-wrap gap-1">
      <UserStatusBadge status={user.status} />
      {user.mustChangePassword && <Badge variant="warning">Temporary password</Badge>}
    </span>
  );
}
