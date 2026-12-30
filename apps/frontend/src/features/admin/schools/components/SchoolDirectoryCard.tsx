import { ArrowRight } from 'lucide-react';
import { formatDate } from '@/lib/date-helper';
import { schoolPalette } from '../config/school-palettes';
import type { School } from '../model/types';
import { SchoolCardContent } from './SchoolCardContent';

export function SchoolDirectoryCard({ school }: { school: School }) {
  return (
    <div className="flex h-full flex-col">
      <SchoolCardContent school={school} palette={schoolPalette(school)} />

      <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
        <span className="text-xs text-neutral-500">
          Added{' '}
          <span className="font-medium text-neutral-700">
            {formatDate(school.createdAt, 'en-GB')}
          </span>
        </span>
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
          View school
          <ArrowRight
            className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </span>
      </div>
    </div>
  );
}
