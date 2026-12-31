import { PortalIcon } from '@/components/PortalIcon';
import type { DataTableColumn } from '@/components/ui/data-table';
import { NameCell } from '@/components/ui/name-cell';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { formatDate } from '@/lib/date-helper';
import { cn } from '@/lib/utils';
import { EventBadge } from '../components/EventBadge';
import { Highlights } from '../components/Highlights';
import { dayLabel, recordEvent, roleLabel, specificAction } from '../model/audit-display';
import type { AuditLog } from '../model/types';
import { TARGETS } from './audit-logs.config';

export function getAuditLogColumns(
  schoolNames: ReadonlyMap<string, string>,
  onOpen: (entry: AuditLog) => void,
): DataTableColumn<AuditLog>[] {
  return [
    {
      key: 'record',
      header: 'Record',
      width: 'minmax(0,1.3fr)',
      cell: (entry) => {
        const { target, schoolId } = entry;
        const { label, icon } = TARGETS[target.type];
        // For a school, this would repeat its own name.
        const school = schoolId && target.type !== 'school' && schoolNames.get(schoolId);
        return (
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-neutral-100">
              <PortalIcon name={icon} />
            </span>
            <div className="min-w-0">
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => {
                  onOpen(entry);
                }}
                className={cn(
                  stretchedLinkClass,
                  'max-w-full cursor-pointer truncate text-left font-semibold text-neutral-900 hover:after:bg-primary/5 focus-visible:after:-outline-offset-2',
                )}
              >
                {target.name}
              </button>
              <p className="truncate text-xs text-neutral-600">
                {label}
                {school && ` · ${school}`}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: 'action',
      header: 'Action',
      width: 'max-content',
      cell: (entry) => (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 @3xl:flex-col @3xl:items-start">
          <EventBadge event={recordEvent(entry)} />
          {specificAction(entry.action) && (
            <span className="text-xs text-neutral-600">{specificAction(entry.action)}</span>
          )}
        </div>
      ),
    },
    {
      key: 'details',
      header: 'Details',
      width: 'minmax(0,1.7fr)',
      cell: (entry) => <Highlights entry={entry} max={2} />,
    },
    {
      key: 'actor',
      header: 'Changed by',
      width: 'minmax(0,1fr)',
      cell: ({ actor }) => (
        <NameCell id={actor.id} name={actor.name} detail={roleLabel(actor.role)} />
      ),
    },
    {
      key: 'time',
      header: 'When',
      width: 'max-content',
      cell: ({ createdAt }) => (
        <time
          dateTime={createdAt}
          className="flex gap-x-2 whitespace-nowrap tabular-nums @3xl:flex-col"
        >
          <span className="text-neutral-900">{dayLabel(createdAt)}</span>
          <span className="text-neutral-600 @3xl:text-xs @3xl:leading-5">
            {formatDate(createdAt, undefined, { timeStyle: 'short' })}
          </span>
        </time>
      ),
    },
  ];
}
