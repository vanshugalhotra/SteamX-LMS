/** Error and empty blocks shared by every list, whether it shows rows or cards. */
import { Plus, SearchX, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';

/** Shown instead of a list that failed to load: message, retry and reference id all come from the central mapping. */
export function ListError({ error, onRetry }: { error?: unknown; onRetry: () => void }) {
  return <ErrorState error={error} onRetry={onRetry} block />;
}

interface ListEmptyStateProps {
  /** What the list holds, e.g. `School`. */
  icon: LucideIcon;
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
  icon,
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
        iconClass="bg-neutral-100 text-neutral-700"
        plain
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
      icon={icon}
      title={`No ${plural} yet`}
      description={description}
      action={
        add && (
          <ButtonLink to={add.to}>
            <Plus aria-hidden="true" />
            {add.label}
          </ButtonLink>
        )
      }
    />
  );
}
