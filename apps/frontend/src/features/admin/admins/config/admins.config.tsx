import { KeyRound, Power, UserRound, type LucideIcon } from 'lucide-react';
import type { FieldConfig } from '@/components/form/FormRenderer';
import {
  ADMIN_STEAMX_ID_HELP,
  ADMIN_STEAMX_ID_MAX_LENGTH,
} from '../../users/model/admin-steamx-id';
import { ADMIN_LIMITS, type AdminFormValues } from '../model/schemas';

export const ADMINS_PAGE_SIZE = 10;
export const ADMINS_SEARCH_MAX_LENGTH = 100;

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
