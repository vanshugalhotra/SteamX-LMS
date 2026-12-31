import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cardGridClass } from '@/components/ui/card-styles';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ListError } from './ListStates';

interface CardData {
  id: string;
  /** Page the whole card opens. */
  to: string;
  /** Link state, e.g. from `useReturnState` so the page can link back to this exact list. */
  state?: unknown;
  content: ReactNode;
  /** Actions shown over the top-right corner, outside the card's link. */
  menu?: ReactNode;
}

interface CardListProps<T> {
  rows: T[] | undefined;
  toCard: (row: T) => CardData;
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
  /** The empty state, with its own action. */
  empty: ReactNode;
  /** The query error; drives the message, retry and reference id. */
  error?: unknown;
  loadingLabel: string;
  /** Height of a loading card. Match it to the real card, so the page does not jump. */
  skeletonClass?: string;
}

/** A list shown as cards, with its loading, empty and error states. */
export function CardList<T>({
  rows,
  toCard,
  isPending,
  isError,
  onRetry,
  empty,
  error,
  loadingLabel,
  skeletonClass = 'h-92',
}: CardListProps<T>) {
  if (isPending) {
    return (
      <div className={cardGridClass} role="status" aria-label={loadingLabel}>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className={skeletonClass} />
        ))}
      </div>
    );
  }
  // A failed refetch keeps the cards already loaded and shows the error above them.
  if (isError && !rows?.length) {
    return <ListError error={error} onRetry={onRetry} />;
  }
  if (!rows?.length) return empty;

  return (
    <>
      {isError && (
        <div className="mb-3">
          <ErrorState error={error} onRetry={onRetry} />
        </div>
      )}
      <ul className={cardGridClass}>
        {rows.map((row) => {
          const card = toCard(row);
          return (
            <li key={card.id} className="relative min-w-0">
              <Link
                to={card.to}
                state={card.state}
                className="group block h-full overflow-hidden rounded-lg border border-border bg-white transition-colors hover:border-neutral-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
              >
                {card.content}
              </Link>
              {card.menu && <div className="absolute top-3 right-3">{card.menu}</div>}
            </li>
          );
        })}
      </ul>
    </>
  );
}
