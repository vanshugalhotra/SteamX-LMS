import type { ReactNode } from 'react';
import type { FieldConfig } from '@/components/form/FormRenderer';
import type { DataTableColumn } from '@/components/ui/data-table';
import { NameCell } from '@/components/ui/name-cell';
import { formatDate } from '@/lib/date-helper';
import { useSchoolSearch } from '../../schools/queries';
import { classSectionInitials, classSectionLabel, type ClassSection } from '../model/types';
import { CLASS_SECTION_NAME_MAX_LENGTH, type ClassSectionFormValues } from '../model/schemas';

export const CLASS_SECTIONS_PAGE_SIZE = 10;
export const CLASS_SECTIONS_SEARCH_MAX_LENGTH = 100;

export function getClassSectionFields(
  isEdit: boolean,
  presetSchoolName?: string,
): FieldConfig<ClassSectionFormValues>[] {
  return [
    isEdit
      ? { name: 'schoolName', label: 'School (cannot be changed)', readOnly: true }
      : {
          name: 'schoolId',
          label: 'School',
          help: "Can't be changed later.",
          type: 'async-select',
          required: true,
          placeholder: 'Search schools by name or code',
          useSearch: useSchoolSearch,
          initialLabel: presetSchoolName,
        },
    {
      name: 'className',
      label: 'Class',
      help: 'Keep one style: “Grade 8”, not “8”.',
      maxLength: CLASS_SECTION_NAME_MAX_LENGTH,
      required: true,
      width: 'half',
      placeholder: 'e.g. Grade 8',
    },
    {
      name: 'sectionName',
      label: 'Section',
      help: isEdit ? 'Use “All” if there is only one.' : 'Leave empty if there is only one.',
      maxLength: CLASS_SECTION_NAME_MAX_LENGTH,
      required: isEdit,
      width: 'half',
      placeholder: 'e.g. A',
    },
  ];
}

export function getClassSectionColumns(
  schoolName: (schoolId: string) => string,
  menu: (section: ClassSection) => ReactNode,
): DataTableColumn<ClassSection>[] {
  return [
    {
      key: 'class',
      header: 'Class section',
      width: '2fr',
      cell: (c) => (
        <NameCell
          id={c.id}
          name={classSectionLabel(c)}
          initials={classSectionInitials(c)}
          className="@max-3xl:pr-12"
        />
      ),
    },
    {
      key: 'school',
      header: 'School',
      width: '2fr',
      mobileLabel: true,
      cell: (c) => schoolName(c.schoolId),
    },
    {
      key: 'added',
      header: 'Added',
      width: '1fr',
      mobileLabel: true,
      cell: (c) => formatDate(c.createdAt, 'en-GB'),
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
