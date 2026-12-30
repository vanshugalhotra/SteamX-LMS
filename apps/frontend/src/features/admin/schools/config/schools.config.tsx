import { MapPin, School, UserRound, type LucideIcon } from 'lucide-react';
import type { FieldConfig } from '@/components/form/FormRenderer';
import { SCHOOL_LIMITS, type SchoolFormValues } from '../model/schemas';
import type { SchoolSort, SchoolStatusFilter } from '../model/types';

/** Fills the three-column grid. */
export const SCHOOLS_PAGE_SIZE = 9;
export const SCHOOLS_SEARCH_MAX_LENGTH = 100;

export interface SchoolFieldGroup {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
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
      description: 'How the school is named across SteamX.',
      icon: School,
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
          maxLength: SCHOOL_LIMITS.code,
          uppercase: true,
          placeholder: 'e.g. GPS-JPR',
          width: 'half',
        },
      ],
    },
    {
      id: 'address',
      title: 'School address',
      description: 'Where the school is.',
      icon: MapPin,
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
          placeholder: 'e.g. Jaipur',
          maxLength: SCHOOL_LIMITS.city,
          required: true,
          width: 'half',
        },
        {
          name: 'state',
          label: 'State',
          placeholder: 'e.g. Rajasthan',
          maxLength: SCHOOL_LIMITS.state,
          required: true,
          width: 'half',
        },
        {
          name: 'postalCode',
          label: 'Postal code',
          placeholder: 'e.g. 302001',
          maxLength: SCHOOL_LIMITS.postalCode,
          required: true,
          width: 'half',
        },
        {
          name: 'country',
          label: 'Country',
          placeholder: 'e.g. India',
          maxLength: SCHOOL_LIMITS.country,
          required: true,
          width: 'half',
        },
      ],
    },
    {
      id: 'contact',
      title: 'Contact information',
      description: 'Who to reach at the school. You can add this later.',
      icon: UserRound,
      fields: [
        {
          name: 'contactName',
          label: 'Contact person name',
          maxLength: SCHOOL_LIMITS.contactName,
          placeholder: 'e.g. Asha Sharma',
        },
        {
          name: 'contactEmail',
          label: 'Contact email',
          type: 'email',
          maxLength: SCHOOL_LIMITS.contactEmail,
          width: 'half',
          placeholder: 'e.g. name@school.edu',
        },
        {
          name: 'contactPhone',
          label: 'Contact phone',
          type: 'tel',
          maxLength: SCHOOL_LIMITS.contactPhone,
          width: 'half',
          placeholder: 'e.g. +91 98765 43210',
        },
      ],
    },
  ];
}
