import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface FilterOption<T extends string> {
  value: T;
  label: string;
  /** How many records match, shown in a small badge. */
  count?: number;
  indicatorClassName?: string;
}

interface SearchBoxProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  maxLength?: number;
  className?: string;
}

export function SearchBox({
  value,
  onChange,
  placeholder,
  label,
  maxLength,
  className,
}: SearchBoxProps) {
  return (
    <label
      className={cn(
        'flex h-11 max-w-md min-w-0 flex-1 items-center gap-2 rounded-lg border border-input bg-white px-3 text-neutral-500 transition-colors hover:border-neutral-500 motion-reduce:transition-none',
        'focus-within:border-primary focus-within:text-primary focus-within:ring-1 focus-within:ring-primary',
        className,
      )}
    >
      <Search className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <input
        type="search"
        value={value}
        maxLength={maxLength}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        placeholder={placeholder}
        aria-label={label}
        className="w-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground sm:text-sm"
      />
    </label>
  );
}

const GROUP_CLASSES = {
  chips: 'flex flex-wrap gap-2',
  segmented:
    'inline-flex min-h-11 max-w-full gap-1 overflow-x-auto [scrollbar-width:none] rounded-lg border border-input bg-white p-0.75',
  tabs: 'flex gap-6 overflow-x-auto [scrollbar-width:none]',
} as const;

const BUTTON_CLASSES = {
  chips: {
    base: 'h-9 rounded-lg border px-3',
    selected: 'border-primary bg-primary-tint text-primary-dark',
    idle: 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100',
  },
  segmented: {
    base: 'h-9 rounded-md px-3 max-sm:flex-1',
    selected: 'bg-primary-tint text-primary-dark',
    idle: 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900',
  },
  tabs: {
    // The clear top border keeps the text in the middle.
    base: 'h-11 shrink-0 border-y-3 border-transparent px-0.5',
    selected: 'border-b-primary text-primary-dark',
    idle: 'text-neutral-600 hover:border-b-neutral-300 hover:text-neutral-900',
  },
} as const;

interface ListToolbarProps<T extends string> {
  filters: FilterOption<T>[];
  filter: T;
  onFilterChange: (value: T) => void;
  filterLabel: string;
  /** `tabs` is for the main filter of a page, inside a `FilterBar`. */
  variant?: 'chips' | 'segmented' | 'tabs';
  className?: string;
}

export function ListToolbar<T extends string>({
  filters,
  filter,
  onFilterChange,
  filterLabel,
  variant = 'chips',
  className,
}: ListToolbarProps<T>) {
  return (
    <div role="group" aria-label={filterLabel} className={cn(GROUP_CLASSES[variant], className)}>
      {filters.map((f) => (
        <button
          key={f.value}
          type="button"
          aria-pressed={filter === f.value}
          onClick={() => {
            onFilterChange(f.value);
          }}
          className={cn(
            'inline-flex items-center justify-center text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none',
            BUTTON_CLASSES[variant].base,
            filter === f.value ? BUTTON_CLASSES[variant].selected : BUTTON_CLASSES[variant].idle,
          )}
        >
          {f.indicatorClassName && (
            <span
              aria-hidden="true"
              className={cn('mr-2 inline-block size-2 rounded-full', f.indicatorClassName)}
            />
          )}
          {f.label}
          {f.count !== undefined && (
            <>
              {' '}
              <span
                className={cn(
                  'ml-2 min-w-5 rounded-full px-1.5 text-center text-xs leading-5 font-semibold',
                  filter === f.value
                    ? 'bg-primary-tint text-primary-dark'
                    : 'bg-neutral-100 text-neutral-600',
                )}
              >
                {f.count.toLocaleString()}
              </span>
            </>
          )}
        </button>
      ))}
    </div>
  );
}
