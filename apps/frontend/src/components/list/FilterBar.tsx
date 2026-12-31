import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface FilterBarProps {
  /** The main filter, as a `ListToolbar` with the `tabs` variant. It gets a line of its own. */
  tabs?: ReactNode;
  /** Search, other filters and sorting. On a phone each takes a full row. */
  children: ReactNode;
  /** Tabs and controls share one line on wide screens, where the space below matters more. */
  inline?: boolean;
}

/** The controls above a list. */
export function FilterBar({ tabs, children, inline = false }: FilterBarProps) {
  return (
    <div
      className={cn(
        'space-y-4',
        inline &&
          'xl:flex xl:items-end xl:justify-between xl:gap-6 xl:space-y-0 xl:border-b xl:border-neutral-200',
      )}
    >
      {tabs && (
        <div className={cn('border-b border-neutral-200', inline && 'xl:shrink-0 xl:border-b-0')}>
          {tabs}
        </div>
      )}
      <div
        className={cn(
          'flex flex-wrap items-center gap-3 max-sm:*:max-w-none max-sm:*:basis-full',
          inline && 'xl:flex-1 xl:justify-end xl:pb-3',
        )}
      >
        {children}
      </div>
    </div>
  );
}
