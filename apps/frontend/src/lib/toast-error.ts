import { toast } from 'sonner';
import { getErrorMessage, getSupportRequestId, type ErrorOverrides } from './api-errors';

/**
 * Toast for a failed action. Message from getErrorMessage; for unexpected errors it also
 * shows the requestId with a Copy button so the user can quote it to support.
 */
export function toastError(
  error: unknown,
  overrides?: ErrorOverrides,
  options?: { id?: string; duration?: number },
) {
  const requestId = getSupportRequestId(error);
  toast.error(getErrorMessage(error, overrides), {
    ...options,
    description: requestId ? `Reference: ${requestId}` : undefined,
    action: requestId
      ? {
          label: 'Copy',
          onClick: () => {
            void navigator.clipboard.writeText(requestId).catch(() => undefined);
          },
        }
      : undefined,
  });
}
