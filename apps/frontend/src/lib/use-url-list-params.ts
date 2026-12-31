/**
 * List state (search, filters, sort, page) kept in the URL, so refresh, Back and shared links
 * restore it. One per page only.
 */
import { useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import type { PageChangeOptions } from './pagination';

/** Mirrors MAX_SEARCH_LENGTH in apps/backend/src/common/query/list-query.decorators.ts. */
export const LIST_SEARCH_MAX_LENGTH = 100;

const SEARCH_DELAY_MS = 300;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PAGE = /^[1-9]\d{0,4}$/;

type Changes = Record<string, string>;

export function useUrlListParams() {
  const [params, setParams] = useSearchParams();
  // Passed on with every change, or the page would forget which list it was opened from.
  const state: unknown = useLocation().state;
  const q = normalizeSearch(params.get('q') ?? '');
  const pageParam = params.get('page') ?? '';
  const page = PAGE.test(pageParam) ? Number(pageParam) : 1;

  // The box shows its own text because the URL is only updated once typing pauses.
  const [search, setSearchText] = useState(q);
  const [seenQ, setSeenQ] = useState(q);
  const [writtenQ, setWrittenQ] = useState(q);
  if (q !== seenQ) {
    setSeenQ(q);
    // Back, Forward or a link changed the search; what the user typed is already in the box.
    if (q !== writtenQ) {
      setWrittenQ(q);
      setSearchText(q);
    }
  }

  // Cleared on unmount: a late write would navigate back to this list.
  const timer = useRef<number | undefined>(undefined);
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    [],
  );

  /** Every change goes back to page 1 unless it sets the page. An empty value removes the param. */
  const write = (changes: Changes, { replace = false, text = search } = {}) => {
    window.clearTimeout(timer.current);
    const nextQ = normalizeSearch(text);
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries({ page: '', q: nextQ, ...changes })) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    setWrittenQ(nextQ);
    setParams(next, { replace, state });
  };

  return {
    search,
    q,
    page,
    setSearch: (text: string) => {
      setSearchText(text);
      window.clearTimeout(timer.current);
      if (normalizeSearch(text) === q) return;
      timer.current = window.setTimeout(() => {
        write({}, { replace: true, text });
      }, SEARCH_DELAY_MS);
    },
    setPage: (next: number, { replace = false }: PageChangeOptions = {}) => {
      write({ page: next > 1 ? String(next) : '' }, { replace });
    },
    /** A param limited to `options`. The first option is the default and is left out of the URL. */
    option: <T extends string>(
      name: string,
      options: readonly { value: T }[],
    ): [T, (value: T) => void] => {
      const fallback = options[0].value;
      const value = options.find((option) => option.value === params.get(name))?.value ?? fallback;
      return [
        value,
        (next) => {
          write({ [name]: next === fallback ? '' : next });
        },
      ];
    },
    /** A param holding a record id; anything that is not a UUID counts as not set. */
    id: (name: string): [string, (value: string) => void] => {
      const value = params.get(name) ?? '';
      return [
        UUID.test(value) ? value : '',
        (next) => {
          write({ [name]: next });
        },
      ];
    },
    /** A param holding a day (YYYY-MM-DD); anything that is not a real date counts as not set. */
    day: (name: string): [string, (value: string) => void] => {
      const value = params.get(name) ?? '';
      const isDay = DAY.test(value) && !Number.isNaN(Date.parse(value));
      return [
        isDay ? value : '',
        (next) => {
          // A date input reports every digit of a typed year, which would fill the Back history.
          write({ [name]: next }, { replace: true });
        },
      ];
    },
    /** Sets several params in one step, e.g. a course change that also clears its module. */
    update: (changes: Changes) => {
      write(changes);
    },
    /** Removes the search and every filter. The sort order stays. */
    clear: () => {
      window.clearTimeout(timer.current);
      setSearchText('');
      setWrittenQ('');
      const sort = params.get('sort');
      setParams(sort ? { sort } : {}, { state });
    },
  };
}

function normalizeSearch(text: string) {
  return text.trim().slice(0, LIST_SEARCH_MAX_LENGTH);
}
