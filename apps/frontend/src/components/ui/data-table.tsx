import type { CSSProperties, ReactNode } from 'react';
import { Inbox } from 'lucide-react';
import { Link } from 'react-router';
import { ListError } from '@/components/list/ListStates';
import { cn } from '@/lib/utils';
import { EmptyState } from './empty-state';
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
      <div className="space-y-2" role="status" aria-label={loadingLabel}>
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-16" />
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
  const grid = 'md:grid md:grid-cols-[var(--table-cols)] md:items-center md:gap-x-4';

  return (
    <div style={style}>
      {isError && (
        <div className="mb-3">
          <ListError error={error} onRetry={onRetry} />
        </div>
      )}
      {/* Visual only: every cell carries its own column name for screen readers. */}
      <div
        aria-hidden="true"
        className={cn('hidden px-4 pb-2 text-xs font-medium text-neutral-600', grid)}
      >
        {columns.map((c) => (
          <span key={c.key}>{c.header}</span>
        ))}
      </div>
      <ul className="space-y-2">
        {rows.map((row) => (
          <li
            key={getRowId(row)}
            className={cn(
              'grid gap-y-2 rounded-lg border border-border bg-white px-4 py-3 transition-colors hover:border-neutral-300 motion-reduce:transition-none',
              grid,
              getRowLink && 'relative isolate hover:border-neutral-400',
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
                  <span className={c.mobileLabel ? 'text-neutral-600 md:sr-only' : 'sr-only'}>
                    {c.header}:{' '}
                  </span>
                )}
                {getRowLink && index === 0 ? (
                  <Link to={getRowLink(row)} state={rowLinkState} className={stretchedLinkClass}>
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
  );
}
