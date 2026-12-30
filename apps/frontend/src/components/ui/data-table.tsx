import type { CSSProperties, ReactNode } from 'react';
import { Inbox } from 'lucide-react';
import { Link } from 'react-router';
import { ListError } from '@/components/list/ListStates';
import { cn } from '@/lib/utils';
import { EmptyState } from './empty-state';
import { ErrorState } from './error-state';
import { Skeleton } from './skeleton';
import { stretchedLinkClass } from './stretched-link';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  width?: string;
  cell: (row: T) => ReactNode;
  mobileLabel?: boolean;
  className?: string;
  /** Holds buttons or links of its own, which stay clickable on top of the row link. */
  interactive?: boolean;
}

/** Rows stack when the table itself is narrow, so an open sidebar counts too. */
interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[] | undefined;
  getRowId: (row: T) => string;
  /** Page the whole row opens. The first column becomes the link text. */
  getRowLink?: (row: T) => string;
  /** Router state for the row link, e.g. useReturnState(). */
  rowLinkState?: unknown;
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
  /** A short title, or a full empty state with its own action. */
  emptyMessage: ReactNode;
  /** The query error; drives the message, retry and reference id. */
  error?: unknown;
  loadingLabel?: string;
}

export function DataTable<T>({
  columns,
  rows,
  getRowId,
  getRowLink,
  rowLinkState,
  isPending,
  isError,
  onRetry,
  emptyMessage,
  error,
  loadingLabel = 'Loading',
}: DataTableProps<T>) {
  if (isPending) {
    return (
      <div
        className="@container divide-y divide-neutral-200 overflow-hidden rounded-lg border border-border bg-white"
        role="status"
        aria-label={loadingLabel}
      >
        <div className="h-10 bg-neutral-50 @max-3xl:hidden" />
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex h-16 items-center gap-4 px-5">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="ml-auto h-4 w-1/5" />
          </div>
        ))}
      </div>
    );
  }

  // A failed refetch keeps the rows already loaded and shows the error above them.
  if (isError && !rows?.length) {
    return <ListError error={error} onRetry={onRetry} />;
  }

  if (!rows?.length) {
    return typeof emptyMessage === 'string' ? (
      <EmptyState icon={Inbox} title={emptyMessage} />
    ) : (
      emptyMessage
    );
  }

  const template = columns.map((c) => c.width ?? '1fr').join(' ');
  const style = { '--table-cols': template } as CSSProperties;
  // The header and every row share the columns of the outer grid, so they always line up.
  const subgrid = '@3xl:col-span-full @3xl:grid @3xl:grid-cols-subgrid @3xl:items-center';

  return (
    <div className="@container" style={style}>
      {isError && (
        <div className="mb-3">
          <ErrorState error={error} onRetry={onRetry} />
        </div>
      )}
      <div className="rounded-lg border border-border bg-white @3xl:grid @3xl:grid-cols-[var(--table-cols)] @3xl:gap-x-6">
        {/* Visual only: every cell carries its own column name for screen readers. */}
        <div
          aria-hidden="true"
          className={cn(
            'hidden rounded-t-lg border-b border-border bg-neutral-50 px-5 py-2.5 text-xs font-medium text-neutral-600',
            subgrid,
          )}
        >
          {columns.map((c) => (
            <span key={c.key}>{c.header}</span>
          ))}
        </div>
        <ul className={cn('divide-y divide-neutral-200', subgrid)}>
          {rows.map((row) => (
            <li
              key={getRowId(row)}
              className={cn(
                // A cell can pin itself to a corner of its row on a phone.
                'relative grid gap-y-2 px-5 py-3 last:rounded-b-lg @max-3xl:first:rounded-t-lg',
                subgrid,
                getRowLink &&
                  'isolate transition-colors hover:bg-primary-tint/50 motion-reduce:transition-none',
              )}
            >
              {columns.map((c, index) => (
                <div
                  key={c.key}
                  className={cn(
                    'min-w-0 text-sm',
                    c.className,
                    c.interactive && getRowLink && 'relative z-10',
                  )}
                >
                  {c.header && (
                    <span className={c.mobileLabel ? 'text-neutral-600 @3xl:sr-only' : 'sr-only'}>
                      {c.header}:{' '}
                    </span>
                  )}
                  {getRowLink && index === 0 ? (
                    <Link
                      to={getRowLink(row)}
                      state={rowLinkState}
                      // Inside the row, or the next row would cover part of the focus ring.
                      className={cn(stretchedLinkClass, 'focus-visible:after:-outline-offset-2')}
                    >
                      {c.cell(row)}
                    </Link>
                  ) : (
                    c.cell(row)
                  )}
                </div>
              ))}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
