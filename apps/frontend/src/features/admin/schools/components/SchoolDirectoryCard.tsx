import { Mail, MapPin, Pencil, School } from 'lucide-react';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { SchoolStatusBadge } from './SchoolStatusBadge';
import type { School as SchoolRecord } from '../model/types';

const ACCENTS = {
  coral: {
    banner: 'bg-coral-500',
    location: 'bg-coral-100 text-coral-800',
    contact: 'bg-coral-100 text-coral-800',
    code: 'bg-coral-100 text-coral-800',
  },
  yellow: {
    banner: 'bg-yellow-500',
    location: 'bg-yellow-100 text-yellow-900',
    contact: 'bg-yellow-100 text-yellow-900',
    code: 'bg-yellow-100 text-yellow-900',
  },
  magenta: {
    banner: 'bg-magenta-500',
    location: 'bg-magenta-100 text-magenta-900',
    contact: 'bg-magenta-100 text-magenta-900',
    code: 'bg-magenta-100 text-magenta-900',
  },
} as const;

export function SchoolDirectoryCard({
  school,
  accent,
}: {
  school: SchoolRecord;
  accent: keyof typeof ACCENTS;
}) {
  const colors = ACCENTS[accent];
  const location = [
    school.streetAddress,
    [school.city, school.state].filter(Boolean).join(', '),
    [school.postalCode, school.country].filter(Boolean).join(' '),
  ]
    .filter(Boolean)
    .join(' · ');
  const contacts = [school.contactName, school.contactEmail, school.contactPhone].filter(Boolean);

  return (
    <div className="relative h-full">
      <div
        aria-hidden="true"
        className={`relative grid h-36 place-items-center overflow-hidden ${colors.banner}`}
      >
        <span className="absolute -left-7 top-14 size-28 rounded-full bg-white/25" />
        <span className="absolute -right-3 -top-10 size-32 rounded-full bg-white/30" />
        <School className="relative size-14 rotate-6 text-brand-navy/25" />
        <div className="absolute right-8 top-16 grid grid-cols-4 gap-2 opacity-30">
          {Array.from({ length: 12 }, (_, index) => (
            <span key={index} className="size-1.5 rounded-full bg-brand-navy" />
          ))}
        </div>
      </div>
      <AvatarInitial
        name={school.name}
        seed={school.id}
        className="absolute top-28 left-6 size-16 rounded-2xl border-4 border-white text-xl shadow-lg"
      />

      <div className="flex min-h-72 flex-col gap-4 p-6 pt-10">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <h2 className="min-w-0 wrap-break-word text-lg leading-snug font-semibold">
            {school.name}
          </h2>
          <SchoolStatusBadge status={school.status} />
        </div>

        <div className="space-y-2.5 text-sm text-brand-navy">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`grid size-11 shrink-0 place-items-center rounded-2xl ${colors.location}`}
            >
              <MapPin className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 wrap-break-word">{location || 'Location not provided'}</span>
          </div>
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`grid size-11 shrink-0 place-items-center rounded-2xl ${colors.contact}`}
            >
              <Mail className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 wrap-break-word text-gray-600">
              {contacts.length ? contacts.join(' · ') : 'No contact added'}
            </span>
          </div>
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-gray-200 pt-4">
          <span className={`rounded-full px-4 py-2 text-xs font-semibold ${colors.code}`}>
            {school.code}
          </span>
          <span className="inline-flex items-center gap-2 rounded-full bg-brand-navy px-5 py-3 text-xs font-semibold text-white transition-colors group-hover:bg-brand-navy/90">
            <Pencil className="size-3.5" aria-hidden="true" />
            Edit
          </span>
        </div>
      </div>
    </div>
  );
}
