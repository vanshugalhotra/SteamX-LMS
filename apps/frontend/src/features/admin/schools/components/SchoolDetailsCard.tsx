import { Pencil } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button-link';
import { Card } from '@/components/ui/card';
import { formatDate } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import type { School } from '../model/types';
import { SchoolStatusBadge } from './SchoolStatusBadge';

export function SchoolDetailsCard({ school }: { school: School }) {
  const details = [
    { label: 'Street address', value: school.streetAddress },
    { label: 'City', value: school.city },
    { label: 'State', value: school.state },
    { label: 'Postal code', value: school.postalCode },
    { label: 'Country', value: school.country },
    { label: 'Contact person', value: school.contactName },
    { label: 'Contact email', value: school.contactEmail },
    { label: 'Contact phone', value: school.contactPhone },
    { label: 'Added', value: formatDate(school.createdAt, 'en-GB') },
  ];

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold">Details</h2>
          <SchoolStatusBadge status={school.status} />
        </div>
        <ButtonLink variant="secondary" to={PATHS.admin.schoolEdit(school.id)}>
          <Pencil className="size-4" aria-hidden="true" />
          Edit school
        </ButtonLink>
      </div>
      <dl className="mt-5 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {details.map(({ label, value }) => (
          <div key={label} className="min-w-0">
            <dt className="text-neutral-600">{label}</dt>
            <dd className="mt-0.5 wrap-break-word font-medium">{value ?? 'Not added'}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
