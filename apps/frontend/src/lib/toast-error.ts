import { toast } from 'sonner';
import { getErrorMessage, getSupportRequestId, type ErrorOverrides } from './api-errors';

/** Long enough to read why something failed. Success toasts keep the default. */
export const ERROR_TOAST_DURATION_MS = 10_000;
// Long enough to read and copy the reference.
const REFERENCE_TOAST_DURATION_MS = 15_000;

async function copyRequestId(requestId: string) {
  try {
    await navigator.clipboard.writeText(requestId);
  } catch {
    toast.error(`Couldn't copy the reference. Note it down: ${requestId}`, {
      duration: REFERENCE_TOAST_DURATION_MS,
    });
  }
}

/**
 * Toast for a failed action. Message from getErrorMessage; for unexpected errors it also
 * shows the requestId with a Copy button so the user can quote it to support.
 * `context` is our own sentence shown before the message.
 */
export function toastError(
  error: unknown,
  overrides?: ErrorOverrides,
  { context, ...options }: { id?: string; duration?: number; context?: string } = {},
) {
  const requestId = getSupportRequestId(error);
  const message = getErrorMessage(error, overrides);
  toast.error(context ? `${context} ${message}` : message, {
    duration: ERROR_TOAST_DURATION_MS,
    ...options,
    ...(requestId ? { duration: REFERENCE_TOAST_DURATION_MS } : {}),
    description: requestId ? `Reference: ${requestId}` : undefined,
    action: requestId
      ? {
          label: 'Copy',
          onClick: () => {
            void copyRequestId(requestId);
          },
        }
      : undefined,
  });
}
