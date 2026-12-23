import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface FilterOption<T extends string> {
  value: T;
  label: string;
  indicatorClassName?: string;
}

interface SearchBoxProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  maxLength?: number;
  className?: string;
  iconPosition?: 'start' | 'end';
  /** Shows the Ctrl K hint. Only for a box that the shortcut focuses. */
  shortcut?: boolean;
}

export function SearchBox({
  value,
  onChange,
  placeholder,
  label,
  maxLength,
  className,
  iconPosition = 'end',
  shortcut = false,
}: SearchBoxProps) {
  return (
    <label
      className={cn(
        'flex h-11 max-w-xs min-w-0 flex-1 items-center gap-2 rounded-lg border border-input bg-white px-3 text-neutral-500 transition-colors hover:border-neutral-500 motion-reduce:transition-none',
        'focus-within:border-primary focus-within:text-neutral-800 focus-within:ring-1 focus-within:ring-primary',
        className,
      )}
    >
      {iconPosition === 'start' && (
        <Search className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      )}
      <input
        type="search"
        value={value}
        maxLength={maxLength}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        placeholder={placeholder}
        aria-label={label}
        className={cn(
          'w-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground sm:text-sm',
        )}
      />
      {iconPosition === 'end' && (
        <Search className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      )}
      {shortcut && (
        <kbd className="shrink-0 rounded-sm border border-border bg-neutral-50 px-1.5 py-0.5 font-sans text-xs text-neutral-600 max-sm:hidden">
          Ctrl K
        </kbd>
      )}
    </label>
  );
}

interface ListToolbarProps<T extends string> {
  filters: FilterOption<T>[];
  filter: T;
  onFilterChange: (value: T) => void;
  filterLabel: string;
  variant?: 'chips' | 'segmented';
  className?: string;
}

export function ListToolbar<T extends string>({
  filters,
  filter,
  onFilterChange,
  filterLabel,
  variant,
  className,
}: ListToolbarProps<T>) {
  const segmented = variant === 'segmented';

  return (
    <div
      role="group"
      aria-label={filterLabel}
      className={cn(
        segmented
          ? 'inline-flex gap-1 rounded-lg border border-border bg-neutral-100 p-1'
          : 'flex flex-wrap gap-2',
        className,
      )}
    >
      {filters.map((f) => (
        <button
          key={f.value}
          type="button"
          aria-pressed={filter === f.value}
          onClick={() => {
            onFilterChange(f.value);
          }}
          className={cn(
            'inline-flex h-9 items-center text-sm font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
            segmented
              ? cn(
                  'rounded-md px-3',
                  filter === f.value
                    ? 'bg-white text-neutral-900 shadow-sm'
                    : 'text-neutral-600 hover:text-neutral-900',
                )
              : cn(
                  'rounded-lg border px-3',
                  filter === f.value
                    ? 'border-primary bg-primary-tint text-primary-dark'
                    : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100',
                ),
          )}
        >
          {f.indicatorClassName && (
            <span
              aria-hidden="true"
              className={cn('mr-2 inline-block size-2 rounded-full', f.indicatorClassName)}
            />
          )}
          {f.label}
        </button>
      ))}
    </div>
  );
}
