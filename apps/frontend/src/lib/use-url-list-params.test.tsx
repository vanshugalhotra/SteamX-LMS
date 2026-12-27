import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUrlListParams } from './use-url-list-params';

const SCHOOL_ID = '11111111-1111-4111-8111-111111111111';
const STATUSES = [{ value: 'ALL' }, { value: 'ACTIVE' }] as const;

function renderList(url: string | { pathname: string; state: unknown }) {
  let children: ReactNode = null;
  const Page = () => children;
  const router = createMemoryRouter([{ path: '*', element: <Page /> }], { initialEntries: [url] });
  const { result } = renderHook(
    () => {
      const list = useUrlListParams();
      const [status, setStatus] = list.option('status', STATUSES);
      const [schoolId, setSchoolId] = list.id('schoolId');
      return { ...list, status, setStatus, schoolId, setSchoolId };
    },
    {
      wrapper: ({ children: hook }) => {
        children = hook;
        return <RouterProvider router={router} />;
      },
    },
  );
  return { result, router, url: () => router.state.location.search };
}

describe('useUrlListParams', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('restores the search, filters and page from the URL', () => {
    const { result } = renderList(`/?q=green&status=ACTIVE&schoolId=${SCHOOL_ID}&page=3`);

    expect(result.current).toMatchObject({
      search: 'green',
      q: 'green',
      status: 'ACTIVE',
      schoolId: SCHOOL_ID,
      page: 3,
    });
  });

  it('ignores values the API would reject', () => {
    const { result } = renderList('/?status=WRONG&schoolId=abc&page=-2');

    expect(result.current).toMatchObject({ status: 'ALL', schoolId: '', page: 1 });
  });

  it('keeps the way back when a filter changes', () => {
    const { result, router } = renderList({ pathname: '/', state: { from: '/list?page=2' } });

    act(() => {
      result.current.setStatus('ACTIVE');
    });

    expect(router.state.location).toMatchObject({
      search: '?status=ACTIVE',
      state: { from: '/list?page=2' },
    });
  });

  it('writes the search once typing pauses, without adding history entries', () => {
    const { result, router, url } = renderList('/?page=4');

    act(() => {
      result.current.setSearch('gre');
    });
    act(() => {
      result.current.setSearch('green ');
    });
    expect(result.current.search).toBe('green ');
    expect(url()).toBe('?page=4');

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(url()).toBe('?q=green');
    expect(router.state.historyAction).toBe('REPLACE');
    expect(result.current.search).toBe('green ');
  });

  it('goes back to page 1 and keeps text still being typed when a filter changes', () => {
    const { result, url } = renderList('/?page=4');

    act(() => {
      result.current.setSearch('green');
    });
    act(() => {
      result.current.setStatus('ACTIVE');
    });

    expect(url()).toBe('?q=green&status=ACTIVE');
  });

  it('follows Back, including the text in the search box', async () => {
    const { result, router } = renderList('/?q=green');

    act(() => {
      result.current.clear();
    });
    expect(result.current).toMatchObject({ search: '', q: '' });

    await act(() => router.navigate(-1));
    expect(result.current).toMatchObject({ search: 'green', q: 'green' });
  });

  it('clears the search and filters but keeps the sort order', () => {
    const { result, url } = renderList('/?q=green&status=ACTIVE&page=2&sort=name');

    act(() => {
      result.current.clear();
    });

    expect(url()).toBe('?sort=name');
  });
});
