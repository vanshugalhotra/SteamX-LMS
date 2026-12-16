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
  shortcut = true,
}: SearchBoxProps) {
  return (
    <label
      className={cn(
        'portal-search-control flex max-w-xs min-w-0 flex-1 items-center gap-2 rounded-full bg-gray-100 px-5 py-3 text-gray-600',
        'focus-within:portal-search-control focus-within:bg-white focus-within:text-brand-navy focus-within:shadow-[0_8px_22px_-10px_rgba(27,24,64,.35)]',
        className,
      )}
    >
      {iconPosition === 'start' && <Search className="size-4 shrink-0" aria-hidden="true" />}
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
          'w-full min-w-0 bg-transparent text-xs text-foreground outline-none placeholder:text-gray-400',
          iconPosition === 'start' && 'flex-1 text-sm',
        )}
      />
      {iconPosition === 'end' && <Search className="size-4 shrink-0" aria-hidden="true" />}
      {shortcut && (
        <kbd className="shrink-0 rounded-lg border border-gray-200 bg-white px-2 py-1 text-[10px] font-semibold text-gray-600 max-sm:hidden">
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
        segmented ? 'inline-flex gap-0.5 rounded-full bg-gray-100 p-1' : 'flex flex-wrap gap-2',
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
            'rounded-full px-4 py-2 text-[11px] font-medium outline-none focus-visible:ring-4 focus-visible:ring-ring/40',
            segmented
              ? filter === f.value
                ? 'bg-white text-foreground shadow-sm'
                : 'text-gray-600'
              : filter === f.value
                ? 'bg-gray-900 text-white'
                : 'bg-gray-100',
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
