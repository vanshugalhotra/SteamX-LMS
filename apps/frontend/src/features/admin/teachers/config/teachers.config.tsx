import type { ReactNode } from 'react';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import type { DataTableColumn } from '@/components/ui/data-table';
import { SteamxIdCell } from '../../users/components/SteamxIdCell';
import { UserAccountBadges } from '../../users/components/UserAccountBadges';
import type { UserListItem, UserStatusFilter } from '../../users/model/types';
import type { FieldConfig } from '@/components/form/FormRenderer';
import { TEACHER_LIMITS, type TeacherFormValues } from '../model/schemas';
import { useSchoolSearch } from '../../schools/queries';

export const TEACHERS_PAGE_SIZE = 10;

/** Backend limit for the `q` search param (UserListQueryDto). */
export const TEACHERS_SEARCH_MAX_LENGTH = 100;

export const TEACHER_STATUS_FILTERS: { value: UserStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All teachers' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
];

export interface TeacherFieldGroup {
  id: string;
  title: string;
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
        <div className="flex min-w-0 items-center gap-3">
          <AvatarInitial name={t.name} seed={t.id} />
          <p className="truncate text-[13px] font-semibold">{t.name}</p>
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
      className: 'md:justify-self-end',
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
