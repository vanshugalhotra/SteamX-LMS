import { ArrowLeft } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { RequestId } from '@/components/ui/error-state';
import { getErrorMessage, getSupportRequestId, isRetryable } from '@/lib/api-errors';
import { pageClass, pageTitleClass } from './student-styles';

/** Replaces a whole page that can't be shown: with our own `message`, or with a load `error`. */
export function StudentPageNotice({
  title,
  back,
  ...reason
}: {
  title: string;
  back: { label: string; to: string };
} & ({ message: string } | { error: unknown; onRetry: () => void })) {
  const failed = 'error' in reason;
  const requestId = failed ? getSupportRequestId(reason.error) : undefined;
  return (
    <section className={pageClass} aria-labelledby="student-notice-title">
      <h1 id="student-notice-title" tabIndex={-1} className={pageTitleClass}>
        {title}
      </h1>
      <Alert variant={failed ? 'error' : 'info'}>
        {failed ? getErrorMessage(reason.error) : reason.message}
        {requestId && <RequestId requestId={requestId} />}
      </Alert>
      <div className="flex flex-wrap gap-3">
        {failed && isRetryable(reason.error) && <Button onClick={reason.onRetry}>Try again</Button>}
        <ButtonLink to={back.to} variant="secondary">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {back.label}
        </ButtonLink>
      </div>
    </section>
  );
}
