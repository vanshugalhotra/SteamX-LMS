import { useEffect } from 'react';

const APP_TITLE = 'STEAMX LMS';

/**
 * Sets the browser tab title, most specific part first:
 * `usePageTitle('Add school', 'Schools')` gives "Add school · Schools · STEAMX LMS".
 * Call it once per screen: of two calls on one screen, only one wins.
 */
export function usePageTitle(...parts: string[]) {
  const title = [...parts, APP_TITLE].join(' · ');
  useEffect(() => {
    document.title = title;
  }, [title]);
}
