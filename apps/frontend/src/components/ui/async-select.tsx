import { useId, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { ChevronDown, Search, X, type LucideIcon } from 'lucide-react';
import { LIST_SEARCH_MAX_LENGTH } from '@/lib/use-url-list-params';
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
  /** Shown below the options, e.g. that typing finds more than is listed. */
  hint?: string;
}

export interface AsyncSelectProps {
  /** The text input, so a form can focus it. */
  ref?: Ref<HTMLInputElement | null>;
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
  /** For list filters, where no label above says what the control is. */
  icon?: LucideIcon;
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
  ref,
  id,
  value,
  onChange,
  onSelectOption,
  useSearch,
  searchContext = '',
  initialLabel = '',
  excludeValues = [],
  placeholder,
  icon: Icon,
  emptyText = 'No results found.',
  className,
  maxLength = LIST_SEARCH_MAX_LENGTH,
  disabled,
  ...aria
}: AsyncSelectProps) {
  const listId = useId();
  const clearId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  useImperativeHandle<HTMLInputElement | null, HTMLInputElement | null>(
    ref,
    () => inputRef.current,
  );
  const [open, setOpen] = useState(false);
  /** What the user typed. Null until they type, and while the list is closed. */
  const [query, setQuery] = useState<string | null>(null);
  const [picked, setPicked] = useState<AsyncOption | null>(null);
  const {
    options: searchOptions,
    isPending,
    isError,
    isStale = false,
    total = 0,
    hint,
  } = useSearch(query ?? '', searchContext);
  const isSearching = isPending || isStale;
  const options = searchOptions.filter((option) => !excludeValues.includes(option.value));
  /** Highlighted option, or -1 for none, so Enter does not pick one the user never chose. */
  const [active, setActive] = useState(-1);

  // `value` can change from outside (Back, Clear filters), so a picked label only counts for it.
  const label = picked?.value === value ? picked.label : initialLabel;
  const shown = query ?? (value ? label : '');
  const selectedIndex = options.findIndex((option) => option.value === value);

  const openList = () => {
    if (open) return;
    setActive(selectedIndex);
    setOpen(true);
  };

  const close = () => {
    setQuery(null);
    setOpen(false);
  };

  // With the label selected, typing replaces it with a new search.
  useLayoutEffect(() => {
    if (!open && document.activeElement === inputRef.current) inputRef.current?.select();
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const option = document.getElementById(`${listId}-${String(active)}`);
    // jsdom has no scrollIntoView.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    option?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active, listId]);

  const choose = (option: AsyncOption) => {
    onChange(option.value);
    onSelectOption?.(option);
    setPicked(option);
    close();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (open) setActive((i) => Math.min(i + 1, options.length - 1));
      else {
        setActive(Math.max(selectedIndex, 0));
        setOpen(true);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (open) setActive((i) => Math.max(i - 1, 0));
      else {
        setActive(Math.max(selectedIndex, 0));
        setOpen(true);
      }
    } else if (e.key === 'Enter' && open && active >= 0) {
      e.preventDefault();
      // Old results do not match the typed text, so Enter would pick the wrong record.
      if (!isStale && active < options.length) choose(options[active]);
    } else if (e.key === 'Escape' && open) {
      // Close only the list, not a dialog around it.
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };

  const hasMore = !isSearching && !isError && total > searchOptions.length;
  const moreText = `Showing ${String(options.length)} of ${String(total)}. Keep typing.`;
  let status = '';
  if (open) {
    if (isSearching) status = 'Searching…';
    else if (isError) status = "Couldn't load results.";
    else if (options.length === 0) status = emptyText;
    else if (hasMore) status = moreText;
    else
      status = `${String(options.length)} ${options.length === 1 ? 'result' : 'results'}${hint ? `. ${hint}` : ''}`;
  }

  return (
    <div
      className="relative"
      onBlur={(e) => {
        // Close only when focus leaves the whole control.
        if (!e.currentTarget.contains(e.relatedTarget)) close();
      }}
    >
      {Icon && (
        <Icon
          className="pointer-events-none absolute top-1/2 left-3 z-1 size-4 -translate-y-1/2 text-neutral-500"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      )}
      <Input
        {...aria}
        ref={inputRef}
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          open && active >= 0 && active < options.length ? `${listId}-${String(active)}` : undefined
        }
        autoComplete="off"
        value={shown}
        maxLength={maxLength}
        placeholder={placeholder}
        disabled={disabled}
        className={cn(
          'pr-11',
          // "All schools" is the current choice of a filter, not a hint, so it reads as normal text.
          Icon && 'pl-9 placeholder:text-neutral-800 disabled:placeholder:text-neutral-500',
          className,
        )}
        onClick={(e) => {
          if (!open) e.currentTarget.select();
          openList();
        }}
        onChange={(e) => {
          // Deleting the chosen label clears the value. Deleting typed search text does not.
          if (e.target.value === '' && query === null) onChange('');
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {value && !disabled ? (
        <button
          id={clearId}
          type="button"
          aria-label={aria['aria-label'] ? `Clear ${aria['aria-label']}` : 'Clear'}
          // Inside a FormField: "Clear" and then the field's label.
          aria-labelledby={id && !aria['aria-label'] ? `${clearId} ${id}-label` : undefined}
          onClick={() => {
            onChange('');
            setQuery(null);
            // This button disappears, so keep the focus in the control.
            inputRef.current?.focus();
          }}
          className="absolute top-1/2 right-0 grid size-11 -translate-y-1/2 place-items-center rounded-md text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-ring"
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

      {/* Always mounted, so screen readers hear the changes. */}
      <span role="status" className="sr-only">
        {status}
      </span>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={`${aria['aria-label'] ?? placeholder ?? 'Search'} options`}
          className="scrollbar-subtle absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-border bg-white p-1 text-neutral-800 shadow-overlay"
        >
          {isError && (
            <li role="presentation" className="px-3 py-2 text-sm text-danger-ink">
              Couldn't load results.
            </li>
          )}
          {!isSearching && !isError && options.length === 0 && (
            <li role="presentation" className="px-3 py-2 text-sm text-neutral-600">
              {emptyText}
            </li>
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
                index === active && 'bg-primary-tint text-primary-dark',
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
          {isSearching && (
            <li role="presentation" className="px-3 py-2 text-sm text-neutral-600">
              Searching…
            </li>
          )}
          {hasMore && (
            <li role="presentation" className="px-3 py-2 text-sm text-neutral-600">
              {moreText}
            </li>
          )}
          {hint && (
            <li
              role="presentation"
              className="mt-1 flex items-center gap-2 border-t border-border px-3 pt-2.5 pb-2 text-sm text-neutral-600"
            >
              <Search className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              {hint}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
