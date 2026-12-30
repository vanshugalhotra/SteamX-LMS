import type { ReactNode } from 'react';
import { KeyRound, School, UserRound, type LucideIcon } from 'lucide-react';
import type { FieldConfig } from '@/components/form/FormRenderer';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import type { DataTableColumn } from '@/components/ui/data-table';
import { useClassSectionSearch } from '../../class-sections/queries';
import { useSchoolSearch } from '../../schools/queries';
import { SteamxIdCell } from '../../users/components/SteamxIdCell';
import { UserAccountBadges } from '../../users/components/UserAccountBadges';
import type { UserListItem } from '../../users/model/types';
import { STUDENT_LIMITS, type StudentFormValues } from '../model/schemas';

export const STUDENTS_PAGE_SIZE = 10;

/** Backend limit for the `q` search param (UserListQueryDto). */
export const STUDENTS_SEARCH_MAX_LENGTH = 100;

export function getStudentColumns(
  schoolName: (schoolId: string | null) => string,
  menu: (user: UserListItem) => ReactNode,
): DataTableColumn<UserListItem>[] {
  return [
    {
      key: 'student',
      header: 'Student',
      width: '2fr',
      cell: (s) => (
        <div className="flex min-w-0 items-center gap-3 @max-3xl:pr-12">
          <AvatarInitial name={s.name} seed={s.id} />
          <p className="truncate text-sm font-semibold text-neutral-900">{s.name}</p>
        </div>
      ),
    },
    {
      key: 'steamxId',
      interactive: true,
      header: 'SteamX ID',
      width: '1fr',
      mobileLabel: true,
      cell: (s) => <SteamxIdCell steamxId={s.steamxId} />,
    },
    {
      key: 'school',
      header: 'School',
      width: '1.6fr',
      mobileLabel: true,
      cell: (s) => schoolName(s.schoolId),
    },
    {
      key: 'status',
      header: 'Status',
      width: '1.2fr',
      cell: (s) => <UserAccountBadges user={s} />,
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

export interface StudentFieldGroup {
  id: string;
  title: string;
  icon: LucideIcon;
  fields: FieldConfig<StudentFormValues>[];
}

/** `fixedSchool`: the school is known (teacher in a delivery), so no school field is shown. */
export function getStudentFieldGroups(
  isEdit: boolean,
  classLabel = '',
  fixedSchool = false,
): StudentFieldGroup[] {
  return [
    {
      id: 'basic',
      title: 'Basic information',
      icon: UserRound,
      fields: [
        {
          name: 'name',
          label: 'Full name',
          maxLength: STUDENT_LIMITS.name,
          required: true,
          // Full width on create so the hint does not push the field out of line.
          width: isEdit ? 'half' : 'full',
          help: isEdit
            ? undefined
            : fixedSchool
              ? 'Check it carefully. The SteamX ID is made from it, and only your SteamX admin can change the name later.'
              : 'Check the spelling. The SteamX ID is made from it and won’t change if you fix the name later.',
        },
        {
          name: 'guardianName',
          label: 'Guardian name',
          maxLength: STUDENT_LIMITS.guardianName,
          width: isEdit ? 'half' : 'full',
          placeholder: 'Optional',
        },
      ],
    },
    {
      id: 'school',
      title: 'School and class',
      icon: School,
      fields: [
        ...(isEdit
          ? ([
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
            ] satisfies FieldConfig<StudentFormValues>[])
          : fixedSchool
            ? []
            : ([
                {
                  name: 'schoolId',
                  label: 'School',
                  help: 'Can’t be changed later.',
                  type: 'async-select',
                  required: true,
                  placeholder: 'Search schools by name or code',
                  useSearch: useSchoolSearch,
                },
              ] satisfies FieldConfig<StudentFormValues>[])),
        {
          name: 'classSectionId',
          label: 'Class section',
          type: 'async-select',
          help: fixedSchool
            ? 'Check it carefully. Only your SteamX admin can change it later.'
            : undefined,
          required: true,
          placeholder: isEdit || fixedSchool ? 'Search class sections' : 'Choose a school first',
          useSearch: useClassSectionSearch,
          dependsOn: 'schoolId',
          initialLabel: classLabel,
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
