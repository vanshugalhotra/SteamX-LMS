import { RefreshCw } from 'lucide-react';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { Button } from '@/components/ui/button';
import type { DataTableColumn } from '@/components/ui/data-table';
import { UserStatusBadge } from '../../users/components/UserStatusBadge';
import type { UserListItem } from '../../users/model/types';

export const CREDENTIAL_RESETS_PAGE_SIZE = 20;
export const CREDENTIAL_RESETS_SEARCH_MAX_LENGTH = 100;

interface CredentialResetColumnsProps {
  onResetClick: (user: UserListItem) => void;
}

export const getCredentialResetColumns = ({
  onResetClick,
}: CredentialResetColumnsProps): DataTableColumn<UserListItem>[] => [
  {
    key: 'user',
    header: 'User',
    width: '2fr',
    cell: (user) => (
      <div className="flex min-w-0 items-center gap-3">
        <AvatarInitial name={user.name} seed={user.id} />
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold">{user.name}</p>
          <p className="truncate text-[11px] text-gray-600">{user.steamxId}</p>
        </div>
      </div>
    ),
  },
  {
    key: 'email',
    header: 'Email',
    width: '1.6fr',
    mobileLabel: true,
    cell: (user) => user.email ?? '-',
  },
  {
    key: 'role',
    header: 'Role',
    width: '1fr',
    cell: (user) => <span className="capitalize">{user.role.name}</span>,
  },
  {
    key: 'status',
    header: 'Status',
    width: '0.8fr',
    cell: (user) => <UserStatusBadge status={user.status} />,
  },
  {
    key: 'actions',
    header: '',
    width: 'auto',
    className: 'md:justify-self-end',
    cell: (user) => (
      <Button
        variant="secondary"
        size="sm"
        onClick={() => {
          onResetClick(user);
        }}
        className="border border-gray-200 bg-white text-foreground hover:bg-gray-100"
      >
        <RefreshCw className="size-3.5" aria-hidden="true" />
        Reset
      </Button>
    ),
  },
];
