import type { FieldConfig } from '@/components/form/FormRenderer';
import type { SchoolFormValues } from '../model/schemas';
import type { SchoolStatusFilter } from '../model/types';
import type { FormSectionAccent } from '@/components/form/FormSection';

export const SCHOOLS_PAGE_SIZE = 10;
export const SCHOOLS_SEARCH_MAX_LENGTH = 120;

export interface SchoolFieldGroup {
  id: string;
  title: string;
  accent: FormSectionAccent;
  fields: FieldConfig<SchoolFormValues>[];
}

export const SCHOOL_STATUS_FILTERS: { value: SchoolStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
];

export function getSchoolFieldGroups(isEdit: boolean): SchoolFieldGroup[] {
  return [
    {
      id: 'basic',
      title: 'Basic information',
      accent: 'coral',
      fields: [
        {
          name: 'name',
          label: 'School name',
          required: true,
          width: 'half',
          placeholder: 'e.g. Greenfield Public School',
        },
        {
          name: 'code',
          label: isEdit ? 'School code (cannot be changed)' : 'School code',
          required: !isEdit,
          readOnly: isEdit,
          width: 'half',
          autoCapitalize: 'characters',
          placeholder: 'e.g. GPS-JPR',
        },
      ],
    },
    {
      id: 'address',
      title: 'School address',
      accent: 'teal',
      fields: [
        { name: 'streetAddress', label: 'Street address', placeholder: 'Building, street, area' },
        { name: 'city', label: 'City', required: true, width: 'half' },
        { name: 'state', label: 'State', required: true, width: 'half' },
        { name: 'postalCode', label: 'Postal code', required: true, width: 'half' },
        { name: 'country', label: 'Country', required: true, width: 'half' },
      ],
    },
    {
      id: 'contact',
      title: 'Contact information',
      accent: 'yellow',
      fields: [
        { name: 'contactName', label: 'Contact person name', width: 'third' },
        {
          name: 'contactEmail',
          label: 'Contact email',
          type: 'email',
          width: 'third',
          placeholder: 'name@school.edu',
        },
        {
          name: 'contactPhone',
          label: 'Contact phone',
          type: 'tel',
          width: 'third',
          placeholder: '+91 98765 43210',
        },
      ],
    },
  ];
}
