import type { ReactNode } from 'react';
import { KeyRound, School, UserRound, type LucideIcon } from 'lucide-react';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import type { DataTableColumn } from '@/components/ui/data-table';
import { SteamxIdCell } from '../../users/components/SteamxIdCell';
import { UserAccountBadges } from '../../users/components/UserAccountBadges';
import type { UserListItem } from '../../users/model/types';
import type { FieldConfig } from '@/components/form/FormRenderer';
import { TEACHER_LIMITS, type TeacherFormValues } from '../model/schemas';
import { useSchoolSearch } from '../../schools/queries';

export const TEACHERS_PAGE_SIZE = 10;

/** Backend limit for the `q` search param (UserListQueryDto). */
export const TEACHERS_SEARCH_MAX_LENGTH = 100;

export interface TeacherFieldGroup {
  id: string;
  title: string;
  icon: LucideIcon;
  fields: FieldConfig<TeacherFormValues>[];
}

export function getTeacherColumns(
  schoolName: (schoolId: string | null) => string,
  menu: (user: UserListItem) => ReactNode,
): DataTableColumn<UserListItem>[] {
  return [
    {
      key: 'teacher',
      header: 'Teacher',
      width: '2fr',
      cell: (t) => (
        <div className="flex min-w-0 items-center gap-3 @max-3xl:pr-12">
          <AvatarInitial name={t.name} seed={t.id} />
          <p className="truncate text-sm font-semibold text-neutral-900">{t.name}</p>
        </div>
      ),
    },
    {
      key: 'steamxId',
      interactive: true,
      header: 'SteamX ID',
      width: '1.5fr',
      mobileLabel: true,
      cell: (t) => <SteamxIdCell steamxId={t.steamxId} />,
    },
    {
      key: 'school',
      header: 'School',
      width: '1.6fr',
      mobileLabel: true,
      cell: (t) => schoolName(t.schoolId),
    },
    {
      key: 'email',
      header: 'Email',
      width: '1.6fr',
      mobileLabel: true,
      cell: (t) => <span className="truncate">{t.email ?? '-'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      width: '1.2fr',
      cell: (t) => <UserAccountBadges user={t} />,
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

export function getTeacherFieldGroups(
  isEdit: boolean,
  presetSchoolName?: string,
): TeacherFieldGroup[] {
  return [
    {
      id: 'basic',
      title: 'Basic information',
      icon: UserRound,
      fields: [
        {
          name: 'name',
          label: 'Full name',
          maxLength: TEACHER_LIMITS.name,
          required: true,
          // Full width on create so the hint does not push the field out of line.
          width: isEdit ? 'half' : 'full',
          help: isEdit
            ? undefined
            : 'Check the spelling. The SteamX ID is made from it and won’t change if you fix the name later.',
        },
        {
          name: 'email',
          label: 'Email',
          type: 'email',
          maxLength: TEACHER_LIMITS.email,
          width: isEdit ? 'half' : 'full',
          placeholder: 'name@school.edu',
        },
        {
          name: 'primaryAssignment',
          label: 'Primary assignment',
          help: 'A note only. It does not add the teacher to a delivery.',
          maxLength: TEACHER_LIMITS.primaryAssignment,
          placeholder: 'Optional, e.g. Grade 8 Science',
        },
      ],
    },
    {
      id: 'school',
      title: 'School',
      icon: School,
      fields: isEdit
        ? [
            {
              name: 'schoolName',
              label: 'School (cannot be changed)',
              readOnly: true,
              width: 'half',
            },
            {
              name: 'steamxId',
              label: 'SteamX ID',
              readOnly: true,
              width: 'half',
            },
          ]
        : [
            {
              name: 'schoolId',
              label: 'School',
              help: 'Can’t be changed later.',
              type: 'async-select',
              required: true,
              placeholder: 'Search schools by name or code',
              useSearch: useSchoolSearch,
              initialLabel: presetSchoolName,
            },
          ],
    },
    {
      id: 'account',
      title: 'Account',
      icon: KeyRound,
      // On edit this section holds the status control (rendered by the form).
      fields: isEdit
        ? []
        : [
            {
              name: 'password',
              label: 'Password',
              type: 'new-password',
              required: true,
            },
          ],
    },
  ];
}
