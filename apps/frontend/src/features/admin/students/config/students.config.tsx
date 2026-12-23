import { Pencil } from 'lucide-react';
import type { FieldConfig } from '@/components/form/FormRenderer';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { ButtonLink } from '@/components/ui/button-link';
import type { DataTableColumn } from '@/components/ui/data-table';
import { PATHS } from '@/lib/paths';
import { useClassSectionSearch } from '../../class-sections/queries';
import { useSchoolSearch } from '../../schools/queries';
import { UserStatusBadge } from '../../users/components/UserStatusBadge';
import type { UserListItem, UserStatusFilter } from '../../users/model/types';
import { STUDENT_LIMITS, type StudentFormValues } from '../model/schemas';

export const STUDENTS_PAGE_SIZE = 10;

/** Backend limit for the `q` search param (UserListQueryDto). */
export const STUDENTS_SEARCH_MAX_LENGTH = 100;

export const STUDENT_STATUS_FILTERS: { value: UserStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All students' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
];

export function getStudentColumns(
  schoolName: (schoolId: string | null) => string,
): DataTableColumn<UserListItem>[] {
  return [
    {
      key: 'student',
      header: 'Student',
      width: '2fr',
      cell: (s) => (
        <div className="flex min-w-0 items-center gap-3">
          <AvatarInitial name={s.name} seed={s.id} />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold">{s.name}</p>
            <p className="truncate text-[11px] text-gray-600">{s.steamxId}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'steamxId',
      header: 'SteamX ID',
      width: '1fr',
      mobileLabel: true,
      cell: (s) => <span className="truncate">{s.steamxId}</span>,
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
      width: '.8fr',
      cell: (s) => <UserStatusBadge status={s.status} />,
    },
    {
      key: 'actions',
      interactive: true,
      header: '',
      width: 'auto',
      className: 'md:justify-self-end',
      cell: (s) => (
        <ButtonLink
          to={PATHS.admin.studentEdit(s.id)}
          variant="secondary"
          size="sm"
          className="border border-gray-200 bg-white text-foreground hover:bg-gray-100"
        >
          <Pencil className="size-3.5" aria-hidden="true" />
          Edit
        </ButtonLink>
      ),
    },
  ];
}

export interface StudentFieldGroup {
  id: string;
  title: string;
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
      fields: [
        {
          name: 'name',
          label: 'Full name',
          maxLength: STUDENT_LIMITS.name,
          required: true,
          width: 'half',
        },
        {
          name: 'guardianName',
          label: 'Guardian name',
          maxLength: STUDENT_LIMITS.guardianName,
          width: 'half',
          placeholder: 'Optional',
        },
      ],
    },
    {
      id: 'school',
      title: 'School and class',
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
                label: 'SteamX ID (cannot be changed)',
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
