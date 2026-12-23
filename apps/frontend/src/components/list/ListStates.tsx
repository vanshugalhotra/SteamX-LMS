/** Error and empty blocks shared by every list, whether it shows rows or cards. */
import { Inbox, SearchX } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';

export function ListError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Alert
      action={
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
      }
    >
      {message}
    </Alert>
  );
}

interface ListEmptyStateProps {
  /** Lower-case plural, e.g. "schools". */
  plural: string;
  /** What the list is for, shown while it has no records at all. */
  description: string;
  /** Left out where records cannot be added, e.g. admins. */
  add?: { label: string; to: string };
  hasFilters: boolean;
  onClearFilters: () => void;
}

export function ListEmptyState({
  plural,
  description,
  add,
  hasFilters,
  onClearFilters,
}: ListEmptyStateProps) {
  if (hasFilters) {
    return (
      <EmptyState
        icon={SearchX}
        title={`No ${plural} match your filters`}
        description="Try a different search, or clear the filters to see the whole list."
        action={
          <Button variant="secondary" onClick={onClearFilters}>
            Clear filters
          </Button>
        }
      />
    );
  }
  return (
    <EmptyState
      icon={Inbox}
      title={`No ${plural} yet`}
      description={description}
      action={add && <ButtonLink to={add.to}>{add.label}</ButtonLink>}
    />
  );
}
