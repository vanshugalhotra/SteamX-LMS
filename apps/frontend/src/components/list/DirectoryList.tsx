import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface DirectoryCardData {
  id: string;
  title: string;
  /** Second line, e.g. "CODE · City". */
  subtitle: ReactNode;
  badge: ReactNode;
  to: string;
  content?: ReactNode;
  tone?: 'coral' | 'yellow' | 'magenta';
}

const FEATURED_SHADOWS = {
  coral:
    'shadow-[0_10px_26px_rgba(255,105,85,0.2)] hover:shadow-[0_16px_34px_rgba(255,105,85,0.34)]',
  yellow:
    'shadow-[0_10px_26px_rgba(242,193,59,0.24)] hover:shadow-[0_16px_34px_rgba(242,193,59,0.38)]',
  magenta:
    'shadow-[0_10px_26px_rgba(242,147,213,0.22)] hover:shadow-[0_16px_34px_rgba(242,147,213,0.34)]',
} as const;

interface DirectoryListProps<T> {
  rows: T[] | undefined;
  toCard: (row: T, index: number) => DirectoryCardData;
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
  emptyMessage: string;
  errorMessage: string;
  loadingLabel: string;
  /** Uses taller skeletons for cards with custom visual content. */
  cardLayout?: 'compact' | 'featured';
  /** Uses one column when rendered inside a narrow sidebar. */
  columns?: 1 | 2;
  /** Highlights the item currently being edited. */
  currentId?: string;
}

export function DirectoryList<T>({
  rows,
  toCard,
  isPending,
  isError,
  onRetry,
  emptyMessage,
  errorMessage,
  loadingLabel,
  cardLayout = 'compact',
  columns = 2,
  currentId,
}: DirectoryListProps<T>) {
  if (isPending) {
    return (
      <div
        className={cn('grid gap-3', columns === 1 ? 'grid-cols-1' : 'md:grid-cols-2')}
        role="status"
        aria-label={loadingLabel}
      >
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className={cn(
              'animate-pulse rounded-2xl bg-gray-100',
              cardLayout === 'featured' ? 'h-80' : 'h-18',
            )}
          />
        ))}
      </div>
    );
  }
  if (isError) {
    return (
      <div className="space-y-3">
        <Alert>{errorMessage}</Alert>
        <Button variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }
  if (!rows?.length) {
    return <p className="p-8 text-center text-sm text-gray-600">{emptyMessage}</p>;
  }

  return (
    <ul className={cn('grid gap-3', columns === 1 ? 'grid-cols-1' : 'md:grid-cols-2')}>
      {rows.map((row, index) => {
        const card = toCard(row, index);
        const current = card.id === currentId;
        return (
          <li key={card.id} className="min-w-0">
            <Link
              to={card.to}
              aria-current={current ? 'true' : undefined}
              className={cn(
                'outline-none focus-visible:ring-4 focus-visible:ring-ring/40',
                card.content
                  ? cn(
                      'group block h-full overflow-hidden rounded-3xl bg-white transition-[transform,box-shadow] duration-300 ease-out motion-safe:hover:-translate-y-1 motion-safe:hover:rotate-[0.4deg] motion-reduce:transition-none',
                      card.tone ? FEATURED_SHADOWS[card.tone] : 'shadow-md hover:shadow-xl',
                    )
                  : 'flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-3 hover:shadow-md',
                current && 'ring-2 ring-coral-500',
              )}
            >
              {card.content ?? (
                <div className="flex min-w-0 items-center gap-3">
                  <AvatarInitial name={card.title} seed={card.id} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold">{card.title}</p>
                    <p className="truncate text-xs text-gray-600">{card.subtitle}</p>
                  </div>
                  {card.badge}
                </div>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
