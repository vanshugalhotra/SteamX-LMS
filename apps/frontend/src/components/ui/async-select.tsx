import { useId, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from './input';

export interface AsyncOption {
  value: string;
  label: string;
  description?: string;
}

export interface AsyncSearchResult {
  options: AsyncOption[];
  isPending: boolean;
  isError: boolean;
  /** True while `options` still belong to an earlier search text. */
  isStale?: boolean;
  /** Matches on the server, when `options` may hold only the first of them. */
  total?: number;
}

export interface AsyncSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onSelectOption?: (option: AsyncOption) => void;
  /** Hook that searches the API for the typed text. `context` is e.g. the chosen school id. */
  useSearch: (search: string, context: string) => AsyncSearchResult;
  /** Extra value the search depends on (e.g. a school id). */
  searchContext?: string;
  /** Label for a `value` the user did not pick here: edit forms and filters read from the URL. */
  initialLabel?: string;
  excludeValues?: readonly string[];
  placeholder?: string;
  /** Shown when nothing matches. Say who is left out, if that is not obvious. */
  emptyText?: string;
  className?: string;
  maxLength?: number;
  disabled?: boolean;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

export function AsyncSelect({
  id,
  value,
  onChange,
  onSelectOption,
  useSearch,
  searchContext = '',
  initialLabel = '',
  excludeValues = [],
  placeholder,
  emptyText = 'No results found.',
  className,
  maxLength = 120,
  disabled,
  ...aria
}: AsyncSelectProps) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<AsyncOption | null>(null);
  const {
    options: searchOptions,
    isPending,
    isError,
    isStale = false,
    total = 0,
  } = useSearch(query, searchContext);
  const isSearching = isPending || isStale;
  const options = searchOptions.filter((option) => !excludeValues.includes(option.value));
  const [active, setActive] = useState(0);

  // `value` can change from outside (Back, Clear filters), so a picked label only counts for it.
  const label = picked?.value === value ? picked.label : initialLabel;
  const shown = open ? query : value ? label : '';

  const choose = (option: AsyncOption) => {
    onChange(option.value);
    onSelectOption?.(option);
    setPicked(option);
    setQuery('');
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      // Old results do not match the typed text, so Enter would pick the wrong record.
      if (!isStale && active < options.length) choose(options[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div
      className="relative"
      onBlur={(e) => {
        // Close only when focus leaves the whole control.
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <Input
        {...aria}
        ref={inputRef}
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          open && active < options.length ? `${listId}-${String(active)}` : undefined
        }
        autoComplete="off"
        value={shown}
        maxLength={maxLength}
        placeholder={placeholder}
        disabled={disabled}
        className={cn('pr-10', className)}
        onClick={() => {
          setOpen(true);
        }}
        onFocus={() => {
          setOpen(true);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
          // Clearing the field also clears the chosen value.
          if (e.target.value === '') onChange('');
        }}
        onKeyDown={onKeyDown}
      />
      {value && !disabled ? (
        <button
          type="button"
          aria-label={`Clear ${aria['aria-label'] ?? 'selection'}`}
          onClick={() => {
            onChange('');
            setQuery('');
            // This button disappears, so keep the focus in the control.
            inputRef.current?.focus();
          }}
          className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-neutral-600 outline-none hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      ) : (
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-neutral-600"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      )}

      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-border bg-white p-1 text-neutral-800 shadow-overlay"
        >
          {isError && <li className="px-3 py-2 text-sm text-danger-ink">Couldn't load results.</li>}
          {!isSearching && !isError && options.length === 0 && (
            <li className="px-3 py-2 text-sm text-neutral-600">{emptyText}</li>
          )}
          {options.map((option, index) => (
            <li
              key={option.value}
              id={`${listId}-${String(index)}`}
              role="option"
              aria-label={`${option.label}${option.description ? ` ${option.description}` : ''}`}
              aria-selected={option.value === value}
              // mousedown (not click) so the input does not blur first.
              onMouseDown={(e) => {
                e.preventDefault();
                choose(option);
              }}
              className={cn(
                'cursor-pointer rounded-md px-3 py-2.5 text-sm',
                index === active && 'bg-neutral-100',
                option.value === value && 'font-semibold text-primary-dark',
              )}
            >
              {option.label}
              {option.description && (
                <span className="ml-2 text-xs font-normal text-neutral-600">
                  {option.description}
                </span>
              )}
            </li>
          ))}
          {/* Below the options, so they do not move while the user types. */}
          {isSearching && <li className="px-3 py-2 text-sm text-neutral-600">Searching…</li>}
          {!isSearching && !isError && total > searchOptions.length && (
            <li className="px-3 py-2 text-sm text-neutral-600">
              Showing {options.length} of {total}. Keep typing.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
