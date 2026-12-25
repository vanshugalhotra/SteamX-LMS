import type { FieldConfig } from '@/components/form/FormRenderer';
import { SCHOOL_LIMITS, type SchoolFormValues } from '../model/schemas';
import type { SchoolSort, SchoolStatusFilter } from '../model/types';

/** Fills the three-column grid. */
export const SCHOOLS_PAGE_SIZE = 9;
export const SCHOOLS_SEARCH_MAX_LENGTH = 100;

export interface SchoolFieldGroup {
  id: string;
  title: string;
  fields: FieldConfig<SchoolFormValues>[];
}

export const SCHOOL_STATUS_FILTERS: { value: SchoolStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
];

/** The backend sorts each key in its natural direction. */
export const SCHOOL_SORT_OPTIONS: { value: SchoolSort; label: string }[] = [
  { value: 'name', label: 'Name (A to Z)' },
  { value: 'code', label: 'Code (A to Z)' },
  { value: 'created', label: 'Newest first' },
];

export function getSchoolFieldGroups(isEdit: boolean): SchoolFieldGroup[] {
  return [
    {
      id: 'basic',
      title: 'Basic information',
      fields: [
        {
          name: 'name',
          label: 'School name',
          required: true,
          maxLength: SCHOOL_LIMITS.name,
          showCount: true,
          placeholder: 'e.g. Greenfield Public School',
        },
        {
          name: 'code',
          label: isEdit ? 'School code (cannot be changed)' : 'School code',
          help: isEdit
            ? undefined
            : "Can't be changed later. Every SteamX ID in this school starts with it.",
          required: !isEdit,
          readOnly: isEdit,
          width: 'half',
          maxLength: SCHOOL_LIMITS.code,
          uppercase: true,
          placeholder: 'e.g. GPS-JPR',
        },
      ],
    },
    {
      id: 'address',
      title: 'School address',
      fields: [
        {
          name: 'streetAddress',
          label: 'Street address',
          placeholder: 'Building, street, area',
          maxLength: SCHOOL_LIMITS.streetAddress,
        },
        {
          name: 'city',
          label: 'City',
          maxLength: SCHOOL_LIMITS.city,
          required: true,
          width: 'half',
        },
        {
          name: 'state',
          label: 'State',
          maxLength: SCHOOL_LIMITS.state,
          required: true,
          width: 'half',
        },
        {
          name: 'postalCode',
          label: 'Postal code',
          maxLength: SCHOOL_LIMITS.postalCode,
          required: true,
          width: 'half',
        },
        {
          name: 'country',
          label: 'Country',
          maxLength: SCHOOL_LIMITS.country,
          required: true,
          width: 'half',
        },
      ],
    },
    {
      id: 'contact',
      title: 'Contact information',
      fields: [
        {
          name: 'contactName',
          label: 'Contact person name',
          maxLength: SCHOOL_LIMITS.contactName,
          width: 'third',
          placeholder: 'e.g. Asha Sharma',
        },
        {
          name: 'contactEmail',
          label: 'Contact email',
          type: 'email',
          maxLength: SCHOOL_LIMITS.contactEmail,
          width: 'third',
          placeholder: 'e.g. name@school.edu',
        },
        {
          name: 'contactPhone',
          label: 'Contact phone',
          type: 'tel',
          maxLength: SCHOOL_LIMITS.contactPhone,
          width: 'third',
          placeholder: 'e.g. +91 98765 43210',
        },
      ],
    },
  ];
}
