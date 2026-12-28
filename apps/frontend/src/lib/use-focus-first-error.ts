import { useCallback, useEffect, useRef, useState } from 'react';
import { scrollToElement } from './scroll';

/**
 * Put the ref around the fields, then call the function when a check fails. A disabled field can't
 * take focus, so pass `busy` when the server can refuse a field: the focus then waits for the end.
 */
export function useFocusFirstError<T extends HTMLElement>(busy = false) {
  const container = useRef<T>(null);
  const [failedChecks, setFailedChecks] = useState(0);
  const handledChecks = useRef(0);

  // An effect, because the errors are only on screen after the next render.
  useEffect(() => {
    if (busy || handledChecks.current === failedChecks) return;
    handledChecks.current = failedChecks;
    const field = container.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"], [data-invalid]',
    );
    if (!field) return;
    scrollToElement(field);
    field.focus({ preventScroll: true });
  }, [failedChecks, busy]);

  const focusFirstError = useCallback(() => {
    setFailedChecks((count) => count + 1);
  }, []);
  return [container, focusFirstError] as const;
}
