import { ArrowRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { formatDateTime } from '@/lib/date-helper';
import { cn } from '@/lib/utils';
import { EVENTS } from '../config/audit-events';
import { actionLabel, highlights, recordEvent } from '../model/audit-display';
import type { AuditLog } from '../model/types';
import { Highlights } from './Highlights';

const MAX_HIGHLIGHTS = 2;

interface RecordHistoryProps {
  /** The newest entries of the record; undefined while loading. */
  entries: AuditLog[] | undefined;
  total: number;
  isError: boolean;
  currentId: string;
  onSelect: (entry: AuditLog) => void;
  onShowAll: () => void;
}

/** Timeline of one record, newest first, with the main values of every change. */
export function RecordHistory({
  entries,
  total,
  isError,
  currentId,
  onSelect,
  onShowAll,
}: RecordHistoryProps) {
  if (!entries) {
    return isError ? (
      <p className="pt-5 text-sm text-neutral-600">
        The history couldn’t be loaded. Close this and try again.
      </p>
    ) : (
      <div role="status" aria-label="Loading the history" className="space-y-3 pt-5">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
    );
  }

  return (
    <div className="pt-5">
      <ol>
        {entries.map((entry, index) => {
          const { icon: Icon, tint } = EVENTS[recordEvent(entry)];
          const isCurrent = entry.id === currentId;
          return (
            <li key={entry.id} className="relative flex gap-3 pb-2.5 last:pb-0">
              {index < entries.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute top-8 bottom-0 left-4 w-px bg-neutral-300"
                />
              )}
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-8 shrink-0 place-items-center rounded-full ring-1 ring-inset',
                  tint,
                )}
              >
                <Icon className="size-4" strokeWidth={1.75} />
              </span>
              <div
                className={cn(
                  'relative min-w-0 flex-1 rounded-lg border border-border px-4 py-2 text-sm transition-colors hover:border-neutral-400 motion-reduce:transition-none',
                  isCurrent && 'border-primary/40 bg-primary-tint/50',
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <button
                    type="button"
                    aria-current={isCurrent ? 'true' : undefined}
                    onClick={() => {
                      onSelect(entry);
                    }}
                    className={cn(
                      stretchedLinkClass,
                      'cursor-pointer text-left font-semibold text-neutral-900',
                    )}
                  >
                    {actionLabel(entry.action)}
                  </button>
                  {isCurrent && <Badge variant="info">Viewing</Badge>}
                </div>
                <p className="text-xs text-neutral-600">
                  {entry.actor.name} ·{' '}
                  <time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time>
                </p>
                {highlights(entry).length > 0 && (
                  <div className="mt-1">
                    <Highlights entry={entry} max={MAX_HIGHLIGHTS} />
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {total > entries.length && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm text-neutral-600">
          <p>
            Showing the latest {entries.length} of {total.toLocaleString()} changes
          </p>
          <Button variant="ghostPrimary" size="sm" onClick={onShowAll}>
            View full history
            <ArrowRight aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  );
}
