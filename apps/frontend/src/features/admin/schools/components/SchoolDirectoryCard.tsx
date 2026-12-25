import { ArrowRight, Mail, MapPin, School } from 'lucide-react';
import { formatDate } from '@/lib/date-helper';
import { SchoolStatusBadge } from './SchoolStatusBadge';
import type { School as SchoolRecord } from '../model/types';

// Banner colours follow the asset thumbnails so admin cards read as one family.
const ACCENTS = {
  coral: 'bg-coral-500',
  yellow: 'bg-yellow-500',
  magenta: 'bg-magenta-500',
} as const;

export function SchoolDirectoryCard({
  school,
  accent,
}: {
  school: SchoolRecord;
  accent: keyof typeof ACCENTS;
}) {
  const location = [
    school.streetAddress,
    [school.city, school.state].filter(Boolean).join(', '),
    [school.postalCode, school.country].filter(Boolean).join(' '),
  ]
    .filter(Boolean)
    .join(' · ');
  const contacts = [school.contactName, school.contactEmail, school.contactPhone].filter(Boolean);

  return (
    <div className="flex h-full flex-col">
      <div
        aria-hidden="true"
        className={`relative grid h-36 place-items-center overflow-hidden text-brand-navy ${ACCENTS[accent]}`}
      >
        <span className="absolute -left-5 top-8 size-20 rounded-full bg-white/25" />
        <span className="absolute -right-3 -top-4 size-14 rounded-full bg-white/20" />
        <div className="relative text-center">
          <School className="mx-auto size-10" />
          <p className="mt-2 text-xs font-semibold tracking-wide">{school.code}</p>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <h2 className="min-w-0 wrap-break-word text-base leading-snug font-semibold">
            {school.name}
          </h2>
          <SchoolStatusBadge status={school.status} />
        </div>

        <dl className="space-y-2 text-[13px] text-gray-600">
          <div className="flex min-w-0 items-start gap-2">
            <dt className="sr-only">Location</dt>
            <MapPin className="mt-0.5 size-4 shrink-0 text-gray-400" aria-hidden="true" />
            <dd className="min-w-0 wrap-break-word">{location || 'Location not provided'}</dd>
          </div>
          <div className="flex min-w-0 items-start gap-2">
            <dt className="sr-only">Contact</dt>
            <Mail className="mt-0.5 size-4 shrink-0 text-gray-400" aria-hidden="true" />
            <dd className="min-w-0 wrap-break-word">
              {contacts.length ? contacts.join(' · ') : 'No contact added'}
            </dd>
          </div>
        </dl>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-gray-100 pt-3">
          <span className="text-xs text-gray-600">
            Added {formatDate(school.createdAt, 'en-GB')}
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-navy">
            Edit details
            <ArrowRight
              className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </span>
        </div>
      </div>
    </div>
  );
}
