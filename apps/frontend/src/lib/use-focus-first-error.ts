import { useCallback, useEffect, useRef, useState } from 'react';
import { scrollToElement } from './scroll';

/** Put the ref around the fields, then call the function when a check fails. */
export function useFocusFirstError<T extends HTMLElement>() {
  const container = useRef<T>(null);
  const [failedChecks, setFailedChecks] = useState(0);

  // An effect, because the errors are only on screen after the next render.
  useEffect(() => {
    if (failedChecks === 0) return;
    const field = container.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"], [data-invalid]',
    );
    if (!field) return;
    scrollToElement(field);
    field.focus({ preventScroll: true });
  }, [failedChecks]);

  const focusFirstError = useCallback(() => {
    setFailedChecks((count) => count + 1);
  }, []);
  return [container, focusFirstError] as const;
}
