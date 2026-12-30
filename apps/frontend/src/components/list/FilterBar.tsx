import type { ReactNode } from 'react';

interface FilterBarProps {
  /** The main filter, as a `ListToolbar` with the `tabs` variant. It gets a line of its own. */
  tabs?: ReactNode;
  /** Search, other filters and sorting. On a phone each takes a full row. */
  children: ReactNode;
}

/** The controls above a list. */
export function FilterBar({ tabs, children }: FilterBarProps) {
  return (
    <div className="space-y-4">
      {tabs && <div className="border-b border-neutral-200">{tabs}</div>}
      <div className="flex flex-wrap items-center gap-3 max-sm:*:max-w-none max-sm:*:basis-full">
        {children}
      </div>
    </div>
  );
}
