import { Check } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage } from '@/lib/api-errors';

export function StudentLessonCompletionAction({
  completed,
  pending,
  error,
  onComplete,
}: {
  completed: boolean;
  pending: boolean;
  error: unknown;
  onComplete: () => void;
}) {
  const forbidden = error instanceof ApiError && error.status === 403;
  const unavailable = error instanceof ApiError && error.status === 404;
  const errorMessage =
    error === null || error === undefined
      ? null
      : unavailable
        ? 'This lesson is no longer available to complete.'
        : forbidden
          ? 'Your course access may be inactive or expired. Restore access, then try again.'
          : `We couldn't save your completion. ${getErrorMessage(error)}`;

  return (
    <div className="space-y-3">
      {errorMessage !== null && <Alert>{errorMessage}</Alert>}
      {!completed && (
        <Button
          type="button"
          variant="default"
          disabled={pending || unavailable}
          onClick={onComplete}
          className="bg-brand-coral text-brand-navy hover:brightness-95"
        >
          {pending ? <Spinner /> : <Check className="size-4" aria-hidden="true" />}
          {pending ? 'Saving completion…' : 'Mark as complete'}
        </Button>
      )}
      {completed && (
        <p
          role="status"
          className="inline-flex items-center gap-2 rounded-xl bg-brand-teal/20 px-4 py-3 text-sm font-semibold text-brand-navy"
        >
          <Check className="size-4" aria-hidden="true" />
          Lesson completed
        </p>
      )}
      {errorMessage !== null && !unavailable && (
        <Button type="button" variant="secondary" disabled={pending} onClick={onComplete}>
          Try again
        </Button>
      )}
    </div>
  );
}
