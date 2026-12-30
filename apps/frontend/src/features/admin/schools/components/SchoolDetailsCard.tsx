import { Mail, MapPin, Phone, UserRound, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import type { School } from '../model/types';

const linkClass =
  'rounded-sm text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

function Detail({
  icon: Icon,
  tint,
  label,
  children,
}: {
  icon: LucideIcon;
  tint: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <span
        aria-hidden="true"
        className={`grid size-10 shrink-0 place-items-center rounded-lg text-neutral-900 ${tint}`}
      >
        <Icon className="size-5" strokeWidth={1.75} />
      </span>
      <div className="min-w-0 text-sm">
        <dt className="text-xs text-neutral-500">{label}</dt>
        <dd className="mt-0.5 wrap-anywhere font-medium text-neutral-900">
          {children ?? <span className="font-normal text-neutral-500">Not added</span>}
        </dd>
      </div>
    </div>
  );
}

export function SchoolDetailsCard({ school, tint }: { school: School; tint: string }) {
  const { contactEmail, contactPhone } = school;

  return (
    <Card className="h-full">
      <h2 className="text-lg font-semibold">Address and contact</h2>
      <dl className="mt-5 grid gap-x-6 gap-y-7 sm:grid-cols-2">
        <Detail icon={MapPin} tint={tint} label="Address">
          {school.streetAddress && <span className="block">{school.streetAddress}</span>}
          <span className="block">
            {school.city}, {school.state} {school.postalCode}
          </span>
          <span className="block">{school.country}</span>
        </Detail>
        <Detail icon={UserRound} tint={tint} label="Contact person">
          {school.contactName}
        </Detail>
        <Detail icon={Mail} tint={tint} label="Email">
          {contactEmail && (
            <a href={`mailto:${contactEmail}`} className={linkClass}>
              {contactEmail}
            </a>
          )}
        </Detail>
        <Detail icon={Phone} tint={tint} label="Phone">
          {contactPhone && (
            <a href={`tel:${contactPhone}`} className={linkClass}>
              {contactPhone}
            </a>
          )}
        </Detail>
      </dl>
    </Card>
  );
}
