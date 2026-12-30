import { CloudAlert } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
import {
  getErrorKind,
  getErrorMessages,
  getSupportRequestId,
  isRetryable,
  type ErrorOverrides,
} from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';

/** Short, copyable reference for support. Render it only for unexpected errors. */
export function RequestId({ requestId }: { requestId: string }) {
  return (
    <span className="mt-1 flex items-center gap-1 text-xs opacity-80">
      Reference: <code className="font-mono">{requestId}</code>
      <CopyButton value={requestId} label="reference" className="size-6 h-6 w-6" />
    </span>
  );
}

interface ErrorStateProps {
  error: unknown;
  /** Our own sentence before the message, e.g. "We couldn't load your grades." */
  context?: string;
  /** Shown as a Retry button when retrying can help. */
  onRetry?: () => void;
  overrides?: ErrorOverrides;
  /** Takes the place of the whole list or page, instead of a line above it. */
  block?: boolean;
  className?: string;
}

/**
 * Inline error for a failed load or failed action. The message comes from getErrorMessage,
 * the behavior (retry, sign in, no retry) from the error kind, and the reference id only
 * for unexpected errors.
 */
export function ErrorState({
  error,
  context,
  onRetry,
  overrides,
  block = false,
  className,
}: ErrorStateProps) {
  const kind = getErrorKind(error);
  const requestId = getSupportRequestId(error);
  const messages = getErrorMessages(error, overrides);

  let action;
  if (kind === 'unauthorized') {
    action = (
      <ButtonLink
        to={PATHS.login}
        variant={block ? 'default' : 'secondary'}
        size={block ? 'default' : 'sm'}
      >
        Sign in
      </ButtonLink>
    );
  } else if (onRetry && isRetryable(error)) {
    action = (
      <Button variant="secondary" size={block ? 'default' : 'sm'} onClick={onRetry}>
        Retry
      </Button>
    );
  }

  if (block) {
    return (
      <div role="alert" className={className}>
        <EmptyState
          icon={CloudAlert}
          iconClass="bg-danger-tint text-danger-ink"
          plain
          title="We couldn't load this"
          description={[context, ...messages].filter(Boolean).join(' ')}
          action={
            (action ?? requestId) && (
              <div className="flex flex-col items-center gap-3">
                {action}
                {requestId && <RequestId requestId={requestId} />}
              </div>
            )
          }
        />
      </div>
    );
  }

  return (
    <Alert className={className} action={action}>
      {messages.length === 1 ? (
        [context, messages[0]].filter(Boolean).join(' ')
      ) : (
        <>
          {context}
          <ul className="list-disc pl-4">
            {messages.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </>
      )}
      {requestId && <RequestId requestId={requestId} />}
    </Alert>
  );
}

/** What a screen keeps in state after a failed action: its own text, or the error to explain. */
export type ActionFailure =
  string | { error: unknown; context?: string; overrides?: ErrorOverrides };

/** Inline notice for a failed action, near the form or button that caused it. */
export function ActionError({
  failure,
  className,
}: {
  failure: ActionFailure;
  className?: string;
}) {
  if (typeof failure === 'string') return <Alert className={className}>{failure}</Alert>;
  return <ErrorState {...failure} className={className} />;
}
