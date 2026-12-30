import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { CourseOutline } from './model/types';

const { reorder } = vi.hoisted(() => ({ reorder: vi.fn() }));
vi.mock('../modules/api/api', () => ({ reorderCourseModules: reorder }));

import { useReorderCourseModules } from '../modules/queries';
import { courseKeys } from './queries';

const module = (id: string) => ({
  id,
  title: id,
  position: 1,
  status: 'DRAFT' as const,
  lessons: [],
});

it('shows the new module order at once and restores the old one when saving fails', async () => {
  const client = new QueryClient();
  const key = courseKeys.outline('course');
  client.setQueryData<CourseOutline>(key, {
    course: {
      id: 'course',
      title: 'Robotics',
      description: null,
      thumbnail: { key: 'robot' },
      status: 'DRAFT',
    },
    modules: [module('a'), module('b')],
  });
  const order = () => client.getQueryData<CourseOutline>(key)?.modules.map(({ id }) => id);
  let fail: (error: Error) => void = () => undefined;
  reorder.mockReturnValue(
    new Promise((_resolve, reject) => {
      fail = reject;
    }),
  );
  const { result } = renderHook(() => useReorderCourseModules(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });

  act(() => {
    result.current.mutate({ courseId: 'course', body: { moduleIds: ['b', 'a'] } });
  });
  await waitFor(() => {
    expect(order()).toEqual(['b', 'a']);
  });

  act(() => {
    fail(new Error('offline'));
  });
  await waitFor(() => {
    expect(order()).toEqual(['a', 'b']);
  });
});
