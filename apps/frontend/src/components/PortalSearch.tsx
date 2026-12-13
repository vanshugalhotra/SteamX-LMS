import { Search } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { ReactNode } from 'react';
import { useNavigate, useLocation } from 'react-router';
import { cn } from '@/lib/utils';

export interface PortalSearchItem {
  label: string;
  to: string;
  group?: string;
  icon?: ReactNode;
}

interface PortalSearchProps {
  items: PortalSearchItem[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  onSearch?: (query: string) => void;
  quickActions?: PortalSearchItem[];
}

export function PortalSearch({
  items,
  placeholder = 'Search pages...',
  ariaLabel = 'Search pages',
  className,
  onSearch,
  quickActions,
}: PortalSearchProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(-1);

  const normalized = query.trim().toLowerCase();
  const results = (
    normalized
      ? items.filter((item) =>
          `${item.label} ${item.group ?? ''}`.toLowerCase().includes(normalized),
        )
      : (quickActions ?? items)
  ).slice(0, 7);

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
    onSearch?.('');
    if (item.to === pathname) {
      window.dispatchEvent(new CustomEvent('steamx:search', { detail: { q: normalized } }));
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
    <div className={cn('relative w-full max-w-130', className)}>
      <label
        className={cn(
          'portal-search-control flex h-11 items-center gap-2 rounded-full border border-transparent bg-gray-100 px-4 text-gray-600',
          'hover:bg-[#efeef9]',
          'focus-within:text-brand-navy focus-within:shadow-[0_8px_22px_-10px_rgba(27,24,64,.35)]',
        )}
      >
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={open}
          aria-controls="portal-search-results"
          aria-label={ariaLabel}
          value={query}
          onChange={(event) => {
            const next = event.target.value;
            setQuery(next);
            setOpen(true);
            setSelected(-1);
            onSearch?.(next);
          }}
          onFocus={() => {
            setOpen(true);
          }}
          onBlur={() => {
            window.setTimeout(() => {
              setOpen(false);
            }, 120);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-gray-400"
        />
        <kbd className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-[10px] font-semibold text-gray-600 max-sm:hidden">
          Ctrl K
        </kbd>
      </label>
      {open && (
        <div
          id="portal-search-results"
          role="listbox"
          className="absolute top-[calc(100%+8px)] left-0 z-50 w-full rounded-2xl border border-gray-200 bg-white p-2 shadow-2xl"
        >
          <p className="px-3 py-1.5 text-xs font-semibold text-gray-600">
            {normalized
              ? results.length
                ? 'Pages'
                : `No pages match "${query.trim()}"`
              : 'Quick actions'}
          </p>
          {results.length ? (
            results.map((item, index) => (
              <button
                key={`${item.to}-${item.label}`}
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
                  'flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-semibold',
                  selected === index ? 'bg-brand-chip text-brand-navy' : 'hover:bg-[#f5f4fa]',
                )}
              >
                <span className="flex items-center gap-3">
                  {item.icon && (
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-gray-200 bg-white">
                      {item.icon}
                    </span>
                  )}
                  <span>{item.label}</span>
                </span>
                <span className="text-[11px] font-normal text-gray-600">
                  {item.to === pathname ? 'Search this page' : (item.group ?? 'Navigate')}
                </span>
              </button>
            ))
          ) : (
            <p className="px-3 py-4 text-center text-sm text-gray-600">No pages found</p>
          )}
        </div>
      )}
    </div>
  );
}
