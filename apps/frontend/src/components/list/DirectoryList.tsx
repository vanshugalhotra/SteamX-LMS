import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Inbox } from 'lucide-react';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { ListError } from './ListStates';

interface DirectoryCardData {
  id: string;
  title: string;
  /** Second line, e.g. "CODE · City". */
  subtitle: ReactNode;
  badge: ReactNode;
  to: string;
  content?: ReactNode;
  /** Actions shown over the top-right corner, outside the card's link. */
  menu?: ReactNode;
}

interface DirectoryListProps<T> {
  rows: T[] | undefined;
  toCard: (row: T, index: number) => DirectoryCardData;
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
  /** A short title, or a full empty state with its own action. */
  emptyMessage: ReactNode;
  /** The query error; drives the message, retry and reference id. */
  error?: unknown;
  loadingLabel: string;
  /** Uses taller skeletons for cards with custom visual content. */
  cardLayout?: 'compact' | 'featured';
  /** Number of columns to use for the directory grid. */
  columns?: 1 | 2 | 3;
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
  error,
  loadingLabel,
  cardLayout = 'compact',
  columns = 2,
  currentId,
}: DirectoryListProps<T>) {
  const gridColumns =
    columns === 1
      ? 'grid-cols-1'
      : columns === 2
        ? 'md:grid-cols-2'
        : 'sm:grid-cols-2 xl:grid-cols-3';

  const gridClass = cn('grid', cardLayout === 'featured' ? 'gap-4' : 'gap-3', gridColumns);

  if (isPending) {
    return (
      <div className={gridClass} role="status" aria-label={loadingLabel}>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className={cardLayout === 'featured' ? 'h-92' : 'h-18'} />
        ))}
      </div>
    );
  }
  // A failed refetch keeps the cards already loaded and shows the error above them.
  if (isError && !rows?.length) {
    return <ListError error={error} onRetry={onRetry} />;
  }
  if (!rows?.length) {
    return typeof emptyMessage === 'string' ? (
      <EmptyState icon={Inbox} title={emptyMessage} />
    ) : (
      emptyMessage
    );
  }

  return (
    <>
      {isError && (
        <div className="mb-3">
          <ErrorState error={error} onRetry={onRetry} />
        </div>
      )}
      <ul className={gridClass}>
        {rows.map((row, index) => {
          const card = toCard(row, index);
          const current = card.id === currentId;
          return (
            <li key={card.id} className="relative min-w-0">
              <Link
                to={card.to}
                aria-current={current ? 'true' : undefined}
                className={cn(
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  card.content
                    ? 'group block h-full overflow-hidden rounded-lg border border-border bg-white transition-colors hover:border-neutral-400 motion-reduce:transition-none'
                    : 'flex items-center gap-3 rounded-lg border border-border bg-white p-3 transition-colors hover:border-neutral-400 motion-reduce:transition-none',
                  current && 'ring-2 ring-primary',
                )}
              >
                {card.content ?? (
                  <div className="flex min-w-0 items-center gap-3">
                    <AvatarInitial name={card.title} seed={card.id} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{card.title}</p>
                      <p className="truncate text-xs text-neutral-600">{card.subtitle}</p>
                    </div>
                    {card.badge}
                  </div>
                )}
              </Link>
              {card.menu && <div className="absolute top-3 right-3">{card.menu}</div>}
            </li>
          );
        })}
      </ul>
    </>
  );
}
