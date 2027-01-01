import type { ReactNode } from 'react';
import { CalendarClock, School } from 'lucide-react';
import { PortalIcon } from '@/components/PortalIcon';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/copy-button';
import { describeDaysAgo, formatDate, formatDateTime } from '@/lib/date-helper';
import { cn } from '@/lib/utils';
import { TARGETS } from '../config/audit-logs.config';
import { roleLabel } from '../model/audit-display';
import type { AuditLog } from '../model/types';

/** Who, when and where, beside the change on wide screens. */
export function EntryFacts({
  entry,
  schoolName,
  onShowActor,
}: {
  entry: AuditLog;
  schoolName?: string;
  onShowActor: () => void;
}) {
  const { actor, target, createdAt, requestId } = entry;
  const type = TARGETS[target.type];
  return (
    <dl className="grid content-start gap-4 md:gap-5 border-border bg-neutral-50 p-5 text-sm max-md:border-b sm:max-md:grid-cols-2 sm:px-6 md:border-r">
      <Fact
        label="Changed by"
        icon={<AvatarInitial name={actor.name} colorId={actor.id} />}
        detail={
          // First control in the dialog, which the browser focuses on opening. One further down
          // would scroll the title out of view.
          <>
            {roleLabel(actor.role)}
            <span className="flex items-center gap-1">
              <span className="min-w-0">{actor.steamxId}</span>
              <CopyButton value={actor.steamxId} label="STEAMX ID" className="-my-2 size-8" />
            </span>
            <Button variant="secondary" size="sm" className="mt-2" onClick={onShowActor}>
              Show all their changes
            </Button>
          </>
        }
      >
        {actor.name}
      </Fact>
      <Fact
        label="When"
        icon={
          <FactIcon className="bg-yellow-200">
            <CalendarClock className="size-5" strokeWidth={1.75} />
          </FactIcon>
        }
        detail={`${formatDate(createdAt, { weekday: 'long' })}, ${describeDaysAgo(createdAt)}`}
      >
        <time dateTime={createdAt}>{formatDateTime(createdAt)}</time>
      </Fact>
      {schoolName && target.type !== 'school' && (
        <Fact
          label="School"
          icon={
            <FactIcon className="bg-teal-200">
              <School className="size-5" strokeWidth={1.75} />
            </FactIcon>
          }
        >
          {schoolName}
        </Fact>
      )}
      <Fact
        // The dialog's title already says it, and a phone has no room to repeat it.
        className="max-md:hidden"
        label="Type of record"
        icon={
          <FactIcon className="bg-magenta-100">
            <PortalIcon name={type.icon} />
          </FactIcon>
        }
      >
        {type.label}
      </Fact>
      {requestId && (
        <div className="border-t border-border pt-4 text-xs text-neutral-600 max-md:hidden">
          <dt>Reference for support</dt>
          <dd className="flex items-center gap-1">
            <span className="min-w-0 wrap-anywhere">{requestId}</span>
            <CopyButton value={requestId} label="reference" className="size-8" />
          </dd>
        </div>
      )}
    </dl>
  );
}

function Fact({
  label,
  icon,
  detail,
  className,
  children,
}: {
  label: string;
  icon: ReactNode;
  detail?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('flex min-w-0 gap-3', className)}>
      {icon}
      <div className="min-w-0">
        <dt className="text-xs text-neutral-600">{label}</dt>
        <dd className="wrap-anywhere">
          <span className="block font-semibold text-neutral-900">{children}</span>
          {detail && <span className="mt-0.5 block text-neutral-700">{detail}</span>}
        </dd>
      </div>
    </div>
  );
}

function FactIcon({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-full text-neutral-900',
        className,
      )}
    >
      {children}
    </span>
  );
}
