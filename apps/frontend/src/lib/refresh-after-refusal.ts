import { getErrorKind } from './api-errors';

/**
 * Error callback for an edit or status change. A refused write means the record or its parent
 * changed after the page loaded, so fetch it again.
 */
export function refreshAfterRefusal(refresh: () => Promise<unknown>) {
  return (error: unknown) =>
    ['forbidden', 'not-found', 'conflict'].includes(getErrorKind(error)) ? refresh() : undefined;
}
