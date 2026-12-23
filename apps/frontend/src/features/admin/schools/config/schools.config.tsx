import type { FieldConfig } from '@/components/form/FormRenderer';
import { SCHOOL_LIMITS, type SchoolFormValues } from '../model/schemas';
import type { SchoolSort, SchoolStatusFilter } from '../model/types';

export const SCHOOLS_PAGE_SIZE = 10;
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
          width: 'half',
          maxLength: SCHOOL_LIMITS.name,
          placeholder: 'e.g. Greenfield Public School',
        },
        {
          name: 'code',
          label: isEdit ? 'School code (cannot be changed)' : 'School code',
          required: !isEdit,
          readOnly: isEdit,
          width: 'half',
          maxLength: SCHOOL_LIMITS.code,
          autoCapitalize: 'characters',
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
        },
        {
          name: 'contactEmail',
          label: 'Contact email',
          type: 'email',
          maxLength: SCHOOL_LIMITS.contactEmail,
          width: 'third',
          placeholder: 'name@school.edu',
        },
        {
          name: 'contactPhone',
          label: 'Contact phone',
          type: 'tel',
          maxLength: SCHOOL_LIMITS.contactPhone,
          width: 'third',
          placeholder: '+91 98765 43210',
        },
      ],
    },
  ];
}
