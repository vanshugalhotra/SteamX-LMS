import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { CopyButton } from '@/components/ui/copy-button';
import {
  getErrorKind,
  getErrorMessage,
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
  /** Shown as a Retry button when retrying can help. */
  onRetry?: () => void;
  overrides?: ErrorOverrides;
  className?: string;
}

/**
 * Inline error for a failed load or failed action. The message comes from getErrorMessage,
 * the behavior (retry, sign in, no retry) from the error kind, and the reference id only
 * for unexpected errors.
 */
export function ErrorState({ error, onRetry, overrides, className }: ErrorStateProps) {
  const kind = getErrorKind(error);
  const requestId = getSupportRequestId(error);

  let action;
  if (kind === 'unauthorized') {
    action = <ButtonLink to={PATHS.login}>Sign in</ButtonLink>;
  } else if (onRetry && isRetryable(error)) {
    action = (
      <Button variant="secondary" size="sm" onClick={onRetry}>
        Retry
      </Button>
    );
  }

  return (
    <Alert className={className} action={action}>
      {getErrorMessage(error, overrides)}
      {requestId && <RequestId requestId={requestId} />}
    </Alert>
  );
}
