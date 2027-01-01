import { CalendarDays, FileText, MapPin, Pencil } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button-link';
import { formatDate } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import { schoolPalette } from '../config/school-palettes';
import type { School } from '../model/types';
import { SchoolIllustration } from './SchoolIllustration';
import { SchoolStatusBadge } from './SchoolStatusBadge';

/** The cover of the school's card, so the page is recognisable as the school that was clicked. */
export function SchoolBanner({ school }: { school: School }) {
  const palette = schoolPalette(school);

  return (
    <header
      className={cn(
        'relative isolate overflow-hidden rounded-lg border border-border text-neutral-900',
        palette.tint,
      )}
    >
      <div className="p-5 sm:p-6 xl:min-h-60 xl:max-w-1/2 xl:p-8 xl:pb-12">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-sm bg-white px-2 py-0.5 text-xs font-semibold">
            <span className="sr-only">School code </span>
            {school.code}
          </span>
          <SchoolStatusBadge status={school.status} className="bg-white" />
        </div>
        <h1 className="mt-3 wrap-anywhere text-xl font-semibold sm:text-2xl">{school.name}</h1>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-neutral-700">
          <p className="flex items-start gap-1.5">
            <MapPin className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>
              {school.city}, {school.state}
            </span>
          </p>
          <p className="flex items-start gap-1.5">
            <CalendarDays
              className="mt-0.5 size-4 shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>Added {formatDate(school.createdAt, 'en-GB')}</span>
          </p>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink
            variant="brand"
            className="rounded-full"
            to={PATHS.admin.schoolEdit(school.id)}
          >
            <Pencil className="size-4" strokeWidth={1.75} aria-hidden="true" />
            Edit school
          </ButtonLink>
          <ButtonLink
            variant="secondary"
            className="rounded-full"
            to={PATHS.admin.schoolReport(school.id)}
          >
            <FileText className="size-4" strokeWidth={1.75} aria-hidden="true" />
            School report
          </ButtonLink>
        </div>
      </div>
      {/* Below the text until there is room for both side by side. The fixed height keeps the building
          clear of a long name. */}
      <SchoolIllustration
        palette={palette}
        active={school.status === 'ACTIVE'}
        scene="banner"
        className="h-32 xl:absolute xl:inset-x-0 xl:bottom-0 xl:-z-10 xl:h-48"
      />
    </header>
  );
}
