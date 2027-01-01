import { useEffect, useState, type RefObject } from 'react';

const NARROW_QUERY = '(max-width: 1000px)';

export function matchesNarrow() {
  return typeof window.matchMedia === 'function' && window.matchMedia(NARROW_QUERY).matches;
}

export function useNarrowViewport() {
  const [narrow, setNarrow] = useState(matchesNarrow);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(NARROW_QUERY);
    const update = () => {
      setNarrow(query.matches);
    };
    query.addEventListener('change', update);
    return () => {
      query.removeEventListener('change', update);
    };
  }, []);
  return narrow;
}

/** True while the element is narrower than `minWidth`, however wide the screen is. */
export function useNarrowBox(ref: RefObject<HTMLElement | null>, minWidth: number) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(([entry]) => {
      const { width } = entry.contentRect;
      // Zero means hidden, not narrow.
      if (width > 0) setNarrow(width < minWidth);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [ref, minWidth]);
  return narrow;
}
