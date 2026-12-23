import { SearchX } from 'lucide-react';
import { getErrorMessage, isNotFoundError } from '@/lib/api-errors';
import { Alert } from './alert';
import { Button } from './button';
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
        title={`${resource} not found`}
        description="It may have been deleted, or the link is not correct."
        action={backLink}
      />
    );
  }
  return (
    <div className="space-y-4">
      <Alert
        action={
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Retry
          </Button>
        }
      >
        {getErrorMessage(error)}
      </Alert>
      {backLink}
    </div>
  );
}
