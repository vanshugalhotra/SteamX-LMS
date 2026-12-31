import { ArrowRight, Minus, Plus, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { ChangeRow } from '../model/audit-display';
import { AuditValue } from './AuditValue';

/** One changed field: the old value in red, the new one in green, and how far apart they are. */
export function ChangeCard({ change }: { change: ChangeRow }) {
  const { field, label, before, after, note, distance, diff } = change;
  return (
    <li className="overflow-hidden rounded-lg border border-border bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-neutral-50 px-4 py-2">
        <h4 className="text-sm font-semibold">{label}</h4>
        {distance && <Badge variant="info">{distance}</Badge>}
      </div>
      <div className="grid items-center gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <Side
          label="Before"
          icon={Minus}
          className="border-danger/20 bg-danger-tint"
          iconClass="bg-danger text-white"
        >
          {diff ? (
            <>
              {diff.start}
              {diff.removed && (
                <del className="rounded-sm bg-danger/20 decoration-danger">{diff.removed}</del>
              )}
              {diff.end}
            </>
          ) : (
            <AuditValue field={field} value={before} />
          )}
        </Side>
        <span
          aria-hidden="true"
          className="grid size-7 place-items-center rounded-full border border-border bg-white text-neutral-600 max-sm:mx-auto max-sm:rotate-90"
        >
          <ArrowRight className="size-4" strokeWidth={1.75} />
        </span>
        <Side
          label="After"
          icon={Plus}
          className="border-success/20 bg-success-tint"
          iconClass="bg-success text-white"
        >
          {diff ? (
            <>
              {diff.start}
              {diff.added && (
                <ins className="rounded-sm bg-success/20 no-underline">{diff.added}</ins>
              )}
              {diff.end}
            </>
          ) : (
            <AuditValue field={field} value={after} />
          )}
        </Side>
      </div>
      {note && <p className="px-4 pb-3 text-xs text-neutral-600">{note}</p>}
    </li>
  );
}

function Side({
  label,
  icon: Icon,
  className,
  iconClass,
  children,
}: {
  label: string;
  icon: LucideIcon;
  className: string;
  iconClass: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('h-full min-w-0 rounded-lg border px-3 py-2.5 text-sm', className)}>
      <p className="flex items-center gap-1.5 text-xs text-neutral-700">
        <span
          aria-hidden="true"
          className={cn('grid size-4 place-items-center rounded-full', iconClass)}
        >
          <Icon className="size-3" strokeWidth={2.5} />
        </span>
        {label}
      </p>
      <div className="mt-1.5 max-h-48 overflow-y-auto font-medium whitespace-pre-line wrap-anywhere text-neutral-900">
        {children}
      </div>
    </div>
  );
}
