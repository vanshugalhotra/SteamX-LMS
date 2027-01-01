/** Top of the report: which school it is about, in the colours of the school's own page. */
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { schoolPalette } from '../config/school-palettes';
import type { School } from '../model/types';
import { SchoolIllustration } from './SchoolIllustration';
import { SchoolStatusBadge } from './SchoolStatusBadge';

export function SchoolReportBanner({ school, action }: { school: School; action: ReactNode }) {
  const palette = schoolPalette(school);
  return (
    <header
      className={cn(
        'relative isolate overflow-hidden rounded-lg border border-border text-neutral-900',
        palette.tint,
      )}
    >
      <div className="flex min-h-36 flex-col items-start justify-center gap-4 p-4 sm:p-6 lg:max-w-3/5">
        <div>
          <h1 className="text-xl font-semibold">School report</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="min-w-0 font-medium wrap-anywhere">{school.name}</p>
            <SchoolStatusBadge status={school.status} className="bg-white" />
          </div>
          <p className="mt-0.5 text-sm wrap-anywhere text-neutral-700">
            {school.code}, {school.city}, {school.state}
          </p>
        </div>
        {action}
      </div>
      <SchoolIllustration
        palette={palette}
        active={school.status === 'ACTIVE'}
        scene="banner"
        className="absolute inset-x-0 bottom-0 -z-10 h-36 max-lg:hidden"
      />
    </header>
  );
}
