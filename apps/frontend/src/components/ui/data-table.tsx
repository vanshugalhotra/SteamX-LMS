import type { CSSProperties, ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Skeleton } from './skeleton';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  width?: string;
  cell: (row: T) => ReactNode;
  mobileLabel?: boolean;
  className?: string;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[] | undefined;
  getRowId: (row: T) => string;
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
  emptyMessage: string;
  errorMessage: string;
  loadingLabel?: string;
}

export function DataTable<T>({
  columns,
  rows,
  getRowId,
  isPending,
  isError,
  onRetry,
  emptyMessage,
  errorMessage,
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

  if (isError) {
    return (
      <Alert
        action={
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Retry
          </Button>
        }
      >
        {errorMessage}
      </Alert>
    );
  }

  if (!rows?.length) {
    return (
      <p className="rounded-lg border border-dashed border-neutral-300 bg-white p-8 text-center text-sm text-neutral-600">
        {emptyMessage}
      </p>
    );
  }

  const template = columns.map((c) => c.width ?? '1fr').join(' ');
  const style = { '--table-cols': template } as CSSProperties;
  const grid = 'md:grid md:grid-cols-[var(--table-cols)] md:items-center md:gap-x-4';

  return (
    <div style={style}>
      <div className={cn('hidden px-4 pb-2 text-xs font-medium text-neutral-600', grid)}>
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
            )}
          >
            {columns.map((c) => (
              <div key={c.key} className={cn('min-w-0 text-sm', c.className)}>
                {c.mobileLabel && <span className="text-neutral-600 md:hidden">{c.header}: </span>}
                {c.cell(row)}
              </div>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
