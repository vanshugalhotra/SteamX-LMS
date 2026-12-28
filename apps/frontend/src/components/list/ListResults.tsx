import { useEffect, useRef, type ReactNode } from 'react';
import { Pagination } from '@/components/ui/pagination';
import type { PageChangeOptions } from '@/lib/pagination';
import { scrollToElement } from '@/lib/scroll';
import { cn } from '@/lib/utils';

interface ListResultsProps {
  /** The current page from the API; undefined until the first load. */
  data: { page: number; limit: number; total: number } | undefined;
  /** True while the rows on screen still belong to the previous search, filter or page. */
  isRefreshing: boolean;
  onPageChange: (page: number, options?: PageChangeOptions) => void;
  label?: string;
  children: ReactNode;
}

/** Frame around list rows or cards: dims stale results and keeps the pagination in one place. */
export function ListResults({
  data,
  isRefreshing,
  onPageChange,
  label,
  children,
}: ListResultsProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const lastPage = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const pastEnd = data !== undefined && !isRefreshing && data.page > lastPage;

  // An old link, or removing the last record of the last page, can point past the end.
  useEffect(() => {
    if (pastEnd) onPageChange(lastPage, { replace: true });
  }, [pastEnd, lastPage, onPageChange]);

  return (
    <section
      ref={sectionRef}
      aria-label={label}
      tabIndex={-1}
      className="scroll-mt-24 outline-none"
    >
      {/* Always mounted, so screen readers hear the change. The pagination announces the rest. */}
      <p role="status" className="sr-only">
        {data?.total === 0 && !isRefreshing ? 'No results' : ''}
      </p>
      <div
        aria-busy={isRefreshing}
        className={cn(
          'transition-opacity motion-reduce:transition-none',
          isRefreshing && 'opacity-50',
        )}
      >
        {children}
      </div>
      {data && data.total > 0 && (
        <Pagination
          page={data.page}
          limit={data.limit}
          total={data.total}
          onPageChange={(page) => {
            onPageChange(page);
            if (!sectionRef.current) return;
            scrollToElement(sectionRef.current);
            // The next Tab goes to the new rows, not below the list.
            sectionRef.current.focus({ preventScroll: true });
          }}
        />
      )}
    </section>
  );
}
