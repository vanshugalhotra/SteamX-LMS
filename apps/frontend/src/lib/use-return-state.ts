import { useLocation } from 'react-router';

/** Link `state` that lets the next page go back to this exact view. Read it with getReturnPath. */
export function useReturnState() {
  const { pathname, search } = useLocation();
  return { from: `${pathname}${search}` };
}
