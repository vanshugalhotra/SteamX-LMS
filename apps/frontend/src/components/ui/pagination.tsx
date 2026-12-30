import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';

interface PaginationProps {
  page: number;
  limit: number;
  total: number;
  onPageChange: (page: number) => void;
}

/** Up to this many pages all get a button. Longer lists show as many slots, with gaps. */
const MAX_SLOTS = 7;

/** First, last and the pages around the current one. The slot count stays the same, so buttons don't move. */
function pageSlots(page: number, pageCount: number): (number | 'start-gap' | 'end-gap')[] {
  if (pageCount <= MAX_SLOTS) return Array.from({ length: pageCount }, (_, i) => i + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, 'end-gap', pageCount];
  if (page >= pageCount - 3) {
    return [1, 'start-gap', ...Array.from({ length: 5 }, (_, i) => pageCount - 4 + i)];
  }
  return [1, 'start-gap', page - 1, page, page + 1, 'end-gap', pageCount];
}

export function Pagination({ page, limit, total, onPageChange }: PaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / limit));
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  return (
    <nav aria-label="Pagination" className="@container pt-4 text-sm text-neutral-600">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="tabular-nums">
          Showing {from}-{to} of {total}
        </p>
        {pageCount > 1 && (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={page <= 1}
              onClick={() => {
                onPageChange(page - 1);
              }}
            >
              <ChevronLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
              Previous
            </Button>
            {/* Narrow panels and phones have no room for the page buttons. */}
            <span className="shrink-0 px-1 whitespace-nowrap tabular-nums @2xl:hidden">
              {page} / {pageCount}
            </span>
            <ul className="hidden items-center gap-1 @2xl:flex">
              {pageSlots(page, pageCount).map((slot) => (
                <li key={slot}>
                  {typeof slot === 'number' ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Page ${String(slot)}`}
                      aria-current={slot === page ? 'page' : undefined}
                      className={cn(
                        'min-w-9 px-2 tabular-nums',
                        slot === page &&
                          'bg-primary-tint text-primary-dark hover:bg-primary-tint hover:text-primary-dark',
                      )}
                      onClick={() => {
                        if (slot !== page) onPageChange(slot);
                      }}
                    >
                      {slot}
                    </Button>
                  ) : (
                    <span aria-hidden="true" className="grid w-9 place-items-center">
                      …
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <Button
              variant="ghost"
              size="sm"
              disabled={page >= pageCount}
              onClick={() => {
                onPageChange(page + 1);
              }}
            >
              Next
              <ChevronRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
    </nav>
  );
}
