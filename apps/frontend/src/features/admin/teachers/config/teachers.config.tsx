import type { ReactNode } from 'react';
import { KeyRound, Power, School, UserRound, type LucideIcon } from 'lucide-react';
import type { DataTableColumn } from '@/components/ui/data-table';
import { NameCell } from '@/components/ui/name-cell';
import { formatDate } from '@/lib/date-helper';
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
  description?: string;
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
      cell: (t) => <NameCell id={t.id} name={t.name} detail={t.email} className="@max-3xl:pr-12" />,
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
      key: 'status',
      header: 'Status',
      // Room for the "Temporary password" badge.
      width: 'minmax(8.5rem, 1.2fr)',
      cell: (t) => <UserAccountBadges user={t} />,
    },
    {
      key: 'createdAt',
      header: 'Added',
      width: 'minmax(6.5rem, .8fr)',
      mobileLabel: true,
      cell: (t) => formatDate(t.createdAt, 'en-GB'),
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
      title: isEdit ? 'Account status' : 'Account',
      description: isEdit ? 'Changes when you save the form.' : undefined,
      icon: isEdit ? Power : KeyRound,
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
