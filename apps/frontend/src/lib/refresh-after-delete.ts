import { getErrorKind } from './api-errors';

/**
 * Mutation callbacks for a delete. A 404 means the record was already deleted elsewhere, so the
 * lists are out of date and refresh too.
 */
export function refreshAfterDelete(refresh: () => Promise<unknown>) {
  return {
    onSuccess: () => refresh(),
    onError: (error: unknown) => {
      if (getErrorKind(error) === 'not-found') void refresh();
    },
  };
}
