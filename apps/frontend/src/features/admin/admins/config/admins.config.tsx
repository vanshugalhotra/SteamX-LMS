import type { ReactNode } from 'react';
import { KeyRound, Power, UserRound, type LucideIcon } from 'lucide-react';
import type { FieldConfig } from '@/components/form/FormRenderer';
import type { DataTableColumn } from '@/components/ui/data-table';
import { NameCell } from '@/components/ui/name-cell';
import { formatDate } from '@/lib/date-helper';
import { SteamxIdCell } from '../../users/components/SteamxIdCell';
import { UserAccountBadges } from '../../users/components/UserAccountBadges';
import {
  ADMIN_STEAMX_ID_HELP,
  ADMIN_STEAMX_ID_MAX_LENGTH,
} from '../../users/model/admin-steamx-id';
import type { UserListItem } from '../../users/model/types';
import { ADMIN_LIMITS, type AdminFormValues } from '../model/schemas';

export const ADMINS_PAGE_SIZE = 10;
export const ADMINS_SEARCH_MAX_LENGTH = 100;

export function getAdminColumns(
  menu: (user: UserListItem) => ReactNode,
): DataTableColumn<UserListItem>[] {
  return [
    {
      key: 'admin',
      header: 'Admin',
      width: '2fr',
      cell: (a) => <NameCell id={a.id} name={a.name} detail={a.email} className="@max-3xl:pr-12" />,
    },
    {
      key: 'steamxId',
      interactive: true,
      header: 'SteamX ID',
      width: '1.5fr',
      mobileLabel: true,
      cell: (a) => <SteamxIdCell steamxId={a.steamxId} />,
    },
    {
      key: 'status',
      header: 'Status',
      // Room for the "Temporary password" badge.
      width: 'minmax(8.5rem, 1.2fr)',
      cell: (a) => <UserAccountBadges user={a} />,
    },
    {
      key: 'createdAt',
      header: 'Added',
      width: 'minmax(6.5rem, .8fr)',
      mobileLabel: true,
      cell: (a) => formatDate(a.createdAt, 'en-GB'),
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

interface AdminFieldGroup {
  id: 'basic' | 'account';
  title: string;
  description?: string;
  icon: LucideIcon;
  fields: FieldConfig<AdminFormValues>[];
}

export function getAdminFieldGroups(isEdit: boolean): AdminFieldGroup[] {
  return [
    {
      id: 'basic',
      title: 'Basic information',
      icon: UserRound,
      fields: [
        {
          name: 'name',
          label: 'Full name',
          maxLength: ADMIN_LIMITS.name,
          required: true,
          width: 'half',
        },
        {
          name: 'email',
          label: 'Email',
          type: 'email',
          maxLength: ADMIN_LIMITS.email,
          width: 'half',
          placeholder: 'name@example.com',
        },
      ],
    },
    {
      id: 'account',
      title: isEdit ? 'Account status' : 'Account',
      description: isEdit ? 'Changes when you save the form.' : undefined,
      icon: isEdit ? Power : KeyRound,
      // On edit this section holds the status control (rendered by the form).
      fields: isEdit
        ? []
        : [
            {
              name: 'steamxId',
              label: 'SteamX ID',
              help: ADMIN_STEAMX_ID_HELP,
              maxLength: ADMIN_STEAMX_ID_MAX_LENGTH,
              required: true,
              autoCapitalize: 'characters',
              placeholder: 'e.g., ADM-PRIYA',
            },
            { name: 'password', label: 'Password', type: 'new-password', required: true },
          ],
    },
  ];
}
