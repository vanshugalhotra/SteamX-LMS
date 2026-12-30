import { KeyRound, Pencil, UserRound, type LucideIcon } from 'lucide-react';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { ButtonLink } from '@/components/ui/button-link';
import type { FieldConfig } from '@/components/form/FormRenderer';
import type { DataTableColumn } from '@/components/ui/data-table';
import { PATHS } from '@/lib/paths';
import { UserStatusBadge } from '../../users/components/UserStatusBadge';
import {
  ADMIN_STEAMX_ID_HELP,
  ADMIN_STEAMX_ID_MAX_LENGTH,
} from '../../users/model/admin-steamx-id';
import type { UserListItem } from '../../users/model/types';
import { ADMIN_LIMITS, type AdminFormValues } from '../model/schemas';

export const ADMINS_PAGE_SIZE = 10;
export const ADMINS_SEARCH_MAX_LENGTH = 100;

export const adminColumns: DataTableColumn<UserListItem>[] = [
  {
    key: 'admin',
    header: 'Admin',
    width: '2fr',
    cell: (a) => (
      <div className="flex min-w-0 items-center gap-3">
        <AvatarInitial name={a.name} seed={a.id} />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-neutral-900">{a.name}</p>
          <p className="truncate text-xs text-neutral-600">{a.steamxId}</p>
        </div>
      </div>
    ),
  },
  { key: 'email', header: 'Email', width: '1.6fr', mobileLabel: true, cell: (a) => a.email ?? '-' },
  {
    key: 'status',
    header: 'Status',
    width: '.8fr',
    cell: (a) => <UserStatusBadge status={a.status} />,
  },
  {
    key: 'actions',
    interactive: true,
    header: '',
    width: 'auto',
    className: '@3xl:justify-self-end',
    cell: (a) => (
      <ButtonLink to={PATHS.admin.adminEdit(a.id)} variant="ghostPrimary" size="sm">
        <Pencil className="size-4" strokeWidth={1.75} aria-hidden="true" />
        Edit
      </ButtonLink>
    ),
  },
];

interface AdminFieldGroup {
  id: 'basic' | 'account';
  title: string;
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
      title: 'Account',
      icon: KeyRound,
      // On edit the form adds the rename button and the status control below the ID.
      fields: isEdit
        ? [{ name: 'steamxId', label: 'SteamX ID', readOnly: true, width: 'half' }]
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
