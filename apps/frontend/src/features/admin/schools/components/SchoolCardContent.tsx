import type { ReactNode } from 'react';
import { MapPin, UserRound, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SchoolPalette } from '../config/school-palettes';
import type { School } from '../model/types';
import { SchoolIllustration } from './SchoolIllustration';
import { SchoolStatusBadge } from './SchoolStatusBadge';

type SchoolCardData = Pick<
  School,
  | 'code'
  | 'name'
  | 'streetAddress'
  | 'city'
  | 'state'
  | 'postalCode'
  | 'country'
  | 'contactName'
  | 'contactEmail'
  | 'contactPhone'
> & {
  /** Left out while the school is still being created. */
  status?: School['status'];
};

/** Cover and details of a school card. The form shows the same thing as its live preview. */
export function SchoolCardContent({
  school,
  palette,
}: {
  school: SchoolCardData;
  palette: SchoolPalette;
}) {
  const address = [school.streetAddress, school.postalCode, school.country]
    .filter(Boolean)
    .join(', ');
  const hasContact = [school.contactName, school.contactEmail, school.contactPhone].some(Boolean);

  return (
    <>
      <div className="relative">
        <SchoolIllustration
          palette={palette}
          active={school.status !== 'INACTIVE'}
          className="h-32"
        />
        <span className="absolute top-3 left-3 rounded-sm bg-white px-2 py-1 text-xs font-semibold text-neutral-900">
          <span className="sr-only">School code </span>
          {school.code}
        </span>
      </div>

      <div className="flex min-w-0 items-start justify-between gap-3 px-5 pt-5">
        <h2 className="min-w-0 wrap-anywhere text-base leading-snug font-semibold">
          {school.name}
        </h2>
        {school.status && <SchoolStatusBadge status={school.status} />}
      </div>

      <dl className="flex-1 space-y-4 px-5 pt-4 pb-5">
        <Detail icon={MapPin} label="Location" tint={palette.tint}>
          <MainLine>
            {school.city}, {school.state}
          </MainLine>
          {address && <SmallLine>{address}</SmallLine>}
        </Detail>
        <Detail icon={UserRound} label="Contact" tint={palette.tint}>
          {school.contactName && <MainLine>{school.contactName}</MainLine>}
          {school.contactEmail && (
            <SmallLine>
              <EmailText email={school.contactEmail} />
            </SmallLine>
          )}
          {school.contactPhone && (
            <SmallLine className="tabular-nums">{school.contactPhone}</SmallLine>
          )}
          {!hasContact && <p className="text-sm text-neutral-500">No contact added</p>}
        </Detail>
      </dl>
    </>
  );
}

function Detail({
  icon: Icon,
  label,
  tint,
  children,
}: {
  icon: LucideIcon;
  label: string;
  tint: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <dt className={cn('grid size-10 shrink-0 place-items-center rounded-lg', tint)}>
        <Icon className="size-5 text-neutral-800" strokeWidth={1.75} aria-hidden="true" />
        <span className="sr-only">{label}</span>
      </dt>
      {/* As tall as the icon, so a single line sits level with it. */}
      <dd className="flex min-h-10 min-w-0 flex-col justify-center wrap-anywhere">{children}</dd>
    </div>
  );
}

function MainLine({ children }: { children: ReactNode }) {
  return <p className="text-sm font-medium text-neutral-900">{children}</p>;
}

function SmallLine({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('text-xs leading-5 text-neutral-600', className)}>{children}</p>;
}

/** A long address breaks before the @ instead of in the middle of a word. */
function EmailText({ email }: { email: string }) {
  const at = email.lastIndexOf('@');
  if (at < 0) return email;
  return (
    <>
      {email.slice(0, at)}
      <wbr />
      {email.slice(at)}
    </>
  );
}
