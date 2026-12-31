import { ArrowRight } from 'lucide-react';
import { highlights } from '../model/audit-display';
import type { AuditLog } from '../model/types';
import { AuditValue } from './AuditValue';

/** The first changes of an entry on one line each, and how many more there are. */
export function Highlights({ entry, max }: { entry: AuditLog; max: number }) {
  const rows = highlights(entry);
  if (rows.length === 0) return <span className="text-neutral-500">-</span>;
  const hidden = rows.length - max;
  return (
    <ul className="space-y-1">
      {rows.slice(0, max).map((row) => (
        <li key={row.field} className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 text-neutral-600">{row.label}:</span>
          {'value' in row ? (
            <AuditValue
              field={row.field}
              value={row.value}
              className="truncate font-medium text-neutral-900"
            />
          ) : row.note ? (
            <span className="truncate text-neutral-900">{row.note}</span>
          ) : (
            <>
              <AuditValue
                field={row.field}
                value={row.before}
                className="truncate text-neutral-600"
              />
              <ArrowRight
                className="size-3.5 shrink-0 text-neutral-500"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="sr-only">changed to</span>
              <AuditValue
                field={row.field}
                value={row.after}
                className="truncate font-medium text-neutral-900"
              />
            </>
          )}
        </li>
      ))}
      {hidden > 0 && <li className="text-xs text-neutral-600">+{hidden} more</li>}
    </ul>
  );
}
