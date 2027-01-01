import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useUpdateDeliveryAssignment,
  useDeleteDeliveryAssignment,
} from '@/features/teacher/assignments/queries';
import { ApiError, apiFetch } from '@/lib/api-client';
import { useUpdateAsset, useUpdateAssetStatus } from './assets/queries';
import { useUpdateCourse } from './courses/queries';
import { useUpdateDeliveryLabel } from './deliveries/queries';
import { useCreateLesson, useSaveLessonContent } from './modules/lessons/queries';
import { useCreateCourseModule } from './modules/queries';
import { useRenewSubscription, useUpdateSubscription } from './subscriptions/queries';
import { useUpdateUser, useUpdateUserStatus } from './users/queries';

vi.mock('@/lib/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-client')>()),
  apiFetch: vi.fn(),
}));

/** Runs the mutation with a list on screen's key in the cache; true when that list is now stale. */
async function isStaleAfter(
  key: readonly string[],
  useChange: () => { mutateAsync: (variables: never) => Promise<unknown> },
) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity }, mutations: { retry: false } },
  });
  client.setQueryData(key, {});
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(useChange, { wrapper });
  await act(async () => {
    await result.current
      .mutateAsync({ id: 'x', deliveryId: 'd', body: {}, payload: {} } as never)
      .catch(() => undefined);
  });
  return client.getQueryState(key)?.isInvalidated;
}

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
});

describe('a change the server refuses reloads the outdated data', () => {
  it.each([
    ['assignment edit', ['deliveries', 'detail', 'd'], useUpdateDeliveryAssignment],
    ['assignment delete', ['deliveries', 'detail', 'd'], useDeleteDeliveryAssignment],
    ['asset rename', ['assets', 'list'], useUpdateAsset],
    ['asset status', ['assets', 'list'], useUpdateAssetStatus],
    ['course edit', ['courses', 'list'], useUpdateCourse],
    ['new lesson', ['courses', 'outline', 'c'], useCreateLesson],
    ['new module', ['courses', 'outline', 'c'], useCreateCourseModule],
    ['delivery name', ['deliveries', 'list'], useUpdateDeliveryLabel],
    ['subscription edit', ['subscriptions', 'list'], useUpdateSubscription],
    ['subscription renewal', ['subscriptions', 'list'], useRenewSubscription],
    ['user edit', ['users', 'list'], useUpdateUser],
    ['user status', ['users', 'list'], useUpdateUserStatus],
  ] as const)('%s', async (_name, key, useChange) => {
    vi.mocked(apiFetch).mockRejectedValue(new ApiError(409, 'Conflict', { code: 'CONFLICT' }));
    expect(await isStaleAfter(key, useChange)).toBe(true);
  });
});

describe('saving a lesson', () => {
  it('reloads where an asset is used, but not its open media link', async () => {
    vi.mocked(apiFetch).mockResolvedValue({});
    expect(await isStaleAfter(['assets', 'detail', 'a'], useSaveLessonContent)).toBe(true);
    expect(await isStaleAfter(['assets', 'access', 'a'], useSaveLessonContent)).toBe(false);
  });
});
