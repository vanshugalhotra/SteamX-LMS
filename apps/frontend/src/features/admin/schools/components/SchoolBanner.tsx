import { Pencil } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button-link';
import { BrandBackdrop } from '@/features/admin/components/BrandBackdrop';
import { formatDate } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import type { School } from '../model/types';
import { SchoolStatusBadge } from './SchoolStatusBadge';

export function SchoolBanner({ school }: { school: School }) {
  return (
    <BrandBackdrop className="rounded-3xl p-6 text-neutral-900 lg:p-8">
      <div className="relative flex flex-wrap items-end justify-between gap-6">
        <div className="flex min-w-0 max-w-2xl flex-col gap-4 sm:flex-row sm:items-center">
          <span
            aria-hidden="true"
            className="grid size-16 shrink-0 place-items-center rounded-lg bg-white font-heading text-2xl font-semibold"
          >
            {school.name.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{school.code}</Badge>
              <SchoolStatusBadge status={school.status} />
            </div>
            <h1 className="mt-2 wrap-break-word text-2xl font-semibold">{school.name}</h1>
            <p className="mt-1 text-sm">
              {school.city}, {school.state} · Added {formatDate(school.createdAt, 'en-GB')}
            </p>
          </div>
        </div>
        <ButtonLink variant="brand" className="rounded-full" to={PATHS.admin.schoolEdit(school.id)}>
          <Pencil className="size-4" aria-hidden="true" />
          Edit school
        </ButtonLink>
      </div>
    </BrandBackdrop>
  );
}
