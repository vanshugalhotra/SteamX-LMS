/** Real <table> building blocks: sortable headers, row hover, selected rows and a dense mode. */
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export type SortDirection = 'asc' | 'desc';

export function Table({
  dense = false,
  className,
  ...props
}: ComponentProps<'table'> & { dense?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-white">
      <table
        data-dense={dense || undefined}
        className={cn('group/table w-full border-collapse text-left text-sm', className)}
        {...props}
      />
    </div>
  );
}

const cellPadding = 'px-4 py-3 group-data-dense/table:py-2';

export function TableRow({
  selected = false,
  className,
  ...props
}: ComponentProps<'tr'> & { selected?: boolean }) {
  return (
    <tr
      data-selected={selected || undefined}
      className={cn(
        'border-b border-border last:border-b-0 hover:bg-neutral-50 data-selected:bg-primary-tint',
        className,
      )}
      {...props}
    />
  );
}

export function TableCell({ className, ...props }: ComponentProps<'td'>) {
  return <td className={cn(cellPadding, 'text-neutral-800', className)} {...props} />;
}
