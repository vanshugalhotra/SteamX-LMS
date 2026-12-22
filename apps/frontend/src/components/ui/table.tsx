/** Real <table> building blocks: sortable headers, row hover, selected rows and a dense mode. */
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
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

interface TableHeaderCellProps extends ComponentProps<'th'> {
  /** Current sort of this column; leave out when the table is sorted by another column. */
  sort?: SortDirection;
  /** Makes the header a sort button. */
  onSort?: () => void;
  children: ReactNode;
}

export function TableHeaderCell({
  sort,
  onSort,
  className,
  children,
  ...props
}: TableHeaderCellProps) {
  const SortIcon = sort === 'asc' ? ArrowUp : sort === 'desc' ? ArrowDown : ArrowUpDown;
  const ariaSort = sort === 'asc' ? 'ascending' : sort === 'desc' ? 'descending' : undefined;

  return (
    <th
      scope="col"
      aria-sort={onSort ? (ariaSort ?? 'none') : undefined}
      className={cn(
        'border-b border-border bg-neutral-50 text-xs font-medium whitespace-nowrap text-neutral-600',
        onSort ? 'p-0' : cellPadding,
        className,
      )}
      {...props}
    >
      {onSort ? (
        <button
          type="button"
          onClick={onSort}
          className={cn(
            'inline-flex w-full items-center gap-1.5 text-left outline-none hover:text-neutral-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
            cellPadding,
            sort && 'text-neutral-900',
          )}
        >
          {children}
          <SortIcon
            className={cn('size-3.5', !sort && 'text-neutral-400')}
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </button>
      ) : (
        children
      )}
    </th>
  );
}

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
