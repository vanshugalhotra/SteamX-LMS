import { Search } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { ReactNode } from 'react';
import { useNavigate, useLocation } from 'react-router';
import { withParams } from '@/lib/paths';
import { cn } from '@/lib/utils';

const MAX_RESULTS = 10;

export interface PortalSearchItem {
  label: string;
  to: string;
  group?: string;
  icon?: ReactNode;
  /** Other words that find this item. */
  keywords?: string;
}

/** A list page that can be searched with `?q=`. */
export interface ListSearch {
  /** Plural, lower case, e.g. "students". */
  name: string;
  to: string;
  /** Text on the right, to tell lists with the same name apart. */
  group?: string;
  icon?: ReactNode;
}

interface PortalSearchProps {
  items: PortalSearchItem[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  quickActions?: PortalSearchItem[];
  /** Offered below the matching pages, to look for the typed text in a list. */
  listSearches?: ListSearch[];
  /** Hint beside the page the user is already on. */
  currentPageLabel?: string;
}

export function PortalSearch({
  items,
  placeholder = 'Search pages...',
  ariaLabel = 'Search pages',
  className,
  quickActions,
  listSearches = [],
  currentPageLabel = 'Current page',
}: PortalSearchProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(-1);

  const normalized = query.trim().toLowerCase();
  const pages = (
    normalized
      ? items.filter((item) =>
          `${item.label} ${item.group ?? ''} ${item.keywords ?? ''}`
            .toLowerCase()
            .includes(normalized),
        )
      : (quickActions ?? items)
  ).slice(0, MAX_RESULTS);
  const results: PortalSearchItem[] = normalized
    ? [
        ...pages,
        ...listSearches.map(({ name, to, group, icon }) => ({
          label: `Search ${name} for "${query.trim()}"`,
          to: withParams(to, { q: query.trim() }),
          group: group ?? 'List',
          icon,
        })),
      ]
    : pages;

  useEffect(() => {
    const handleShortcut = (event: globalThis.KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const target = event.target;
      if (
        key === '/' &&
        target instanceof HTMLElement &&
        (target.matches('input, textarea, select') || target.isContentEditable)
      ) {
        return;
      }
      if ((key === 'k' && (event.ctrlKey || event.metaKey)) || (key === '/' && event.key === '/')) {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => {
      window.removeEventListener('keydown', handleShortcut);
    };
  }, []);

  function selectItem(item: PortalSearchItem) {
    setQuery('');
    setOpen(false);
    if (item.to === pathname) {
      inputRef.current?.blur();
      return;
    }
    void navigate(item.to);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setSelected((current) =>
        results.length ? (current < 0 ? 0 : (current + 1) % results.length) : -1,
      );
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setSelected((current) =>
        results.length
          ? current < 0
            ? results.length - 1
            : (current - 1 + results.length) % results.length
          : -1,
      );
    } else if (event.key === 'Enter' && open && results[selected >= 0 ? selected : 0]) {
      event.preventDefault();
      selectItem(results[selected >= 0 ? selected : 0]);
    } else if (event.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
    }
  }

  return (
    <div
      className={cn('w-full max-w-130 sm:relative', className)}
      onBlur={(event) => {
        // Moving between the input and its results is not leaving the search.
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <label
        className={cn(
          'flex h-11 items-center gap-2 rounded-lg border border-input bg-neutral-50 px-3 text-neutral-500 transition-colors hover:border-neutral-500 hover:bg-white motion-reduce:transition-none',
          'focus-within:border-primary focus-within:bg-white focus-within:text-primary focus-within:ring-1 focus-within:ring-primary',
        )}
      >
        <Search className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={open}
          aria-controls="portal-search-results"
          aria-activedescendant={
            open && results[selected] ? `portal-search-option-${String(selected)}` : undefined
          }
          aria-label={ariaLabel}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setSelected(-1);
          }}
          onFocus={() => {
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground sm:text-sm"
        />
        <kbd className="rounded-sm border border-neutral-300 bg-white px-1.5 py-0.5 font-sans text-xs text-neutral-600 max-sm:hidden">
          Ctrl K
        </kbd>
      </label>
      {open && (
        <div
          // Keep focus in the input while pressing a result, or the list would close before the
          // click lands (Safari does not focus buttons on click).
          onMouseDown={(event) => {
            event.preventDefault();
          }}
          // On a phone it spans the sticky header, because the search box itself is too narrow.
          className="scrollbar-subtle absolute top-[calc(100%+8px)] inset-x-0 z-50 max-h-[70svh] overflow-y-auto max-sm:inset-x-3 rounded-lg border border-border bg-white p-1 shadow-overlay"
        >
          <p className="px-3 py-1.5 text-xs font-medium text-neutral-600">
            {normalized
              ? pages.length
                ? 'Pages'
                : `No pages match "${query.trim()}"`
              : 'Quick actions'}
          </p>
          <div id="portal-search-results" role="listbox">
            {results.map((item, index) => (
              <button
                key={`${item.to}-${item.label}`}
                id={`portal-search-option-${String(index)}`}
                type="button"
                role="option"
                aria-selected={selected === index}
                onMouseEnter={() => {
                  setSelected(index);
                }}
                onClick={() => {
                  selectItem(item);
                }}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm font-medium text-neutral-800',
                  selected === index && 'bg-primary-tint text-primary-dark',
                )}
              >
                <span className="flex min-w-0 items-center gap-3">
                  {item.icon && (
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-white">
                      {item.icon}
                    </span>
                  )}
                  <span className="min-w-0 wrap-break-word">{item.label}</span>
                </span>
                <span className="shrink-0 text-xs font-normal text-neutral-600">
                  {item.to === pathname ? currentPageLabel : (item.group ?? 'Navigate')}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
