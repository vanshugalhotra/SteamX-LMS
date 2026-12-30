import { RefreshCw } from 'lucide-react';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { Button } from '@/components/ui/button';
import type { DataTableColumn } from '@/components/ui/data-table';
import { SteamxIdCell } from '../../users/components/SteamxIdCell';
import { UserAccountBadges } from '../../users/components/UserAccountBadges';
import type { UserListItem } from '../../users/model/types';

export const CREDENTIAL_RESETS_PAGE_SIZE = 20;
export const CREDENTIAL_RESETS_SEARCH_MAX_LENGTH = 100;

export const RESET_ROLES = [
  { value: 'teacher', label: 'Teachers' },
  { value: 'student', label: 'Students' },
] as const;

interface CredentialResetColumnsProps {
  role: (typeof RESET_ROLES)[number]['value'];
  schoolName: (schoolId: string | null) => string;
  onResetClick: (user: UserListItem) => void;
}

export const getCredentialResetColumns = ({
  role,
  schoolName,
  onResetClick,
}: CredentialResetColumnsProps): DataTableColumn<UserListItem>[] => [
  {
    key: 'user',
    header: 'User',
    width: '2fr',
    cell: (user) => (
      <div className="flex min-w-0 items-center gap-3">
        <AvatarInitial name={user.name} seed={user.id} />
        <p className="truncate text-sm font-semibold text-neutral-900">{user.name}</p>
      </div>
    ),
  },
  {
    key: 'steamxId',
    header: 'SteamX ID',
    width: '1.5fr',
    mobileLabel: true,
    cell: (user) => <SteamxIdCell steamxId={user.steamxId} />,
  },
  {
    key: 'school',
    header: 'School',
    width: '1.6fr',
    mobileLabel: true,
    cell: (user) => schoolName(user.schoolId),
  },
  // Students have no email.
  ...(role === 'teacher'
    ? [
        {
          key: 'email',
          header: 'Email',
          width: '1.6fr',
          mobileLabel: true,
          cell: (user: UserListItem) => <span className="truncate">{user.email ?? '-'}</span>,
        },
      ]
    : []),
  {
    key: 'status',
    header: 'Status',
    width: '1.2fr',
    cell: (user) => <UserAccountBadges user={user} />,
  },
  {
    key: 'actions',
    header: '',
    width: 'auto',
    className: '@3xl:justify-self-end',
    cell: (user) => (
      <Button
        variant="ghostPrimary"
        size="sm"
        onClick={() => {
          onResetClick(user);
        }}
      >
        <RefreshCw className="size-4" strokeWidth={1.75} aria-hidden="true" />
        Reset
      </Button>
    ),
  },
];
