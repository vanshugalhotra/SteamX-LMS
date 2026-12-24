/** Error and empty blocks shared by every list, whether it shows rows or cards. */
import { Inbox, SearchX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';

/** Failed list or page load: message, retry and reference id all come from the central mapping. */
export function ListError({ error, onRetry }: { error?: unknown; onRetry: () => void }) {
  return <ErrorState error={error} onRetry={onRetry} />;
}

interface ListEmptyStateProps {
  /** Lower-case plural, e.g. "schools". */
  plural: string;
  /** What the list is for, shown while it has no records at all. */
  description: string;
  /** Left out where records cannot be added from the list. */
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
