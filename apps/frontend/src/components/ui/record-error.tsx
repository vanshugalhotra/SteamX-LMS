import { SearchX } from 'lucide-react';
import { isNotFoundError } from '@/lib/api-errors';
import { ErrorState } from './error-state';
import { ButtonLink } from './button-link';
import { EmptyState } from './empty-state';

interface RecordErrorProps {
  /** Sentence-case name of the record, e.g. "Class section". */
  resource: string;
  /** Null when the id belongs to another kind of record, e.g. a student id on a teacher page. */
  error: unknown;
  backTo: string;
  /** e.g. "Back to schools". */
  backLabel: string;
  onRetry: () => void;
}

/** Shown instead of a record that does not exist or could not be loaded. */
export function RecordError({ resource, error, backTo, backLabel, onRetry }: RecordErrorProps) {
  const backLink = (
    <ButtonLink to={backTo} variant="secondary">
      {backLabel}
    </ButtonLink>
  );

  if (error === null || isNotFoundError(error)) {
    return (
      <EmptyState
        icon={SearchX}
        iconClass="bg-neutral-100 text-neutral-700"
        plain
        title={`${resource} not found`}
        description="It may have been deleted, or the link is not correct."
        action={backLink}
      />
    );
  }
  return (
    <div className="space-y-4">
      <ErrorState error={error} onRetry={onRetry} block />
      <div className="flex justify-center">{backLink}</div>
    </div>
  );
}
