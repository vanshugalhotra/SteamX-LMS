import type { ReactNode } from 'react';
import type { DataTableColumn } from '@/components/ui/data-table';
import { NameCell } from '@/components/ui/name-cell';
import { formatDate } from '@/lib/date-helper';
import { SteamxIdCell } from '../components/SteamxIdCell';
import { UserAccountBadges } from '../components/UserAccountBadges';
import { USER_ROLES } from '../model/roles';
import type { UserListItem, UserRoleKey } from '../model/types';

interface UserColumnsOptions {
  role: UserRoleKey;
  menu: (user: UserListItem) => ReactNode;
  /** Adds a School column. Leave it out for admins, who have no school. */
  schoolNames?: ReadonlyMap<string, string>;
  /** The last column holds a button with text, so the name needs more room beside it on a phone. */
  wideAction?: boolean;
}

/** Table columns of the admin, teacher and student lists, and of credential resets. */
export function getUserColumns({
  role,
  menu,
  schoolNames,
  wideAction = false,
}: UserColumnsOptions): DataTableColumn<UserListItem>[] {
  const schoolColumn: DataTableColumn<UserListItem> = {
    key: 'school',
    header: 'School',
    width: '1.6fr',
    mobileLabel: true,
    cell: (user) => (user.schoolId && schoolNames?.get(user.schoolId)) ?? '-',
  };

  return [
    {
      key: 'name',
      header: USER_ROLES[role].label,
      width: '2fr',
      // Students have no email, so they get no second line.
      cell: (user) => (
        <NameCell
          id={user.id}
          name={user.name}
          detail={user.email}
          className={wideAction ? '@max-3xl:pr-24' : '@max-3xl:pr-12'}
        />
      ),
    },
    {
      key: 'steamxId',
      interactive: true,
      header: 'SteamX ID',
      width: '1.5fr',
      mobileLabel: true,
      cell: (user) => <SteamxIdCell steamxId={user.steamxId} />,
    },
    ...(schoolNames ? [schoolColumn] : []),
    {
      key: 'status',
      header: 'Status',
      // Room for the "Temporary password" badge.
      width: 'minmax(8.5rem, 1.2fr)',
      cell: (user) => <UserAccountBadges user={user} />,
    },
    {
      key: 'createdAt',
      header: 'Added',
      width: 'minmax(6.5rem, .8fr)',
      mobileLabel: true,
      cell: (user) => formatDate(user.createdAt, 'en-GB'),
    },
    {
      key: 'actions',
      interactive: true,
      header: '',
      width: 'auto',
      // On a phone it sits beside the name.
      className: '@max-3xl:absolute @max-3xl:top-3.5 @max-3xl:right-3 @3xl:justify-self-end',
      cell: menu,
    },
  ];
}
