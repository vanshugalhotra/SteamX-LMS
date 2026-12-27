import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import {
  assignDeliveryTeacher,
  createDelivery,
  enrollDeliveryStudents,
  fetchDelivery,
  removeDeliveryTeacher,
  updateDeliveryStatus,
} from './api/api';
import {
  fetchDeliveryReleaseOutline,
  releaseDeliveryLesson,
  releaseDeliveryModule,
  unreleaseDeliveryLesson,
} from '@/features/deliveries/api/api';
import { subscriptionKeys } from '@/features/admin/subscriptions/queries';
import { deliveryReadKeys } from '@/features/deliveries/queries';
import { teacherDashboardKeys } from '@/features/teacher/dashboard/queries';
import type { Delivery, ReleaseOutlineResponse } from './model/types';
import {
  deliveryKeys,
  useAssignDeliveryTeacher,
  useCreateDelivery,
  useDelivery,
  useDeliveryReleaseOutline,
  useEnrollDeliveryStudents,
  useReleaseDeliveryLesson,
  useReleaseDeliveryModule,
  useRemoveDeliveryTeacher,
  useUnreleaseDeliveryModule,
  useUnreleaseDeliveryLesson,
  useUpdateDeliveryStatus,
} from './queries';

vi.mock('./api/api', () => ({
  assignDeliveryTeacher: vi.fn(),
  createDelivery: vi.fn(),
  removeDeliveryTeacher: vi.fn(),
  enrollDeliveryStudents: vi.fn(),
  fetchDeliveries: vi.fn(),
  fetchDelivery: vi.fn(),
  fetchDeliveryReleaseOutline: vi.fn(),
  updateDeliveryLabel: vi.fn(),
  updateDeliveryStatus: vi.fn(),
}));

vi.mock('@/features/deliveries/api/api', () => ({
  fetchDeliveryReleaseOutline: vi.fn(),
  releaseDeliveryLesson: vi.fn(),
  unreleaseDeliveryLesson: vi.fn(),
  releaseDeliveryModule: vi.fn(),
}));

const mockedCreateDelivery = vi.mocked(createDelivery);
const mockedEnrollDeliveryStudents = vi.mocked(enrollDeliveryStudents);
const mockedFetchDelivery = vi.mocked(fetchDelivery);
const mockedFetchDeliveryReleaseOutline = vi.mocked(fetchDeliveryReleaseOutline);
const mockedReleaseDeliveryLesson = vi.mocked(releaseDeliveryLesson);
const mockedUnreleaseDeliveryLesson = vi.mocked(unreleaseDeliveryLesson);
const mockedReleaseDeliveryModule = vi.mocked(releaseDeliveryModule);

const deliveryResponse: Delivery = {
  id: 'delivery-id',
  schoolId: 'school-id',
  course: { id: 'course-id', title: 'Robotics' },
  label: 'Grade 5 Blue',
  academicYear: '2026-27',
  status: 'ACTIVE',
  displayName: 'Robotics - Grade 5 Blue - 2026-27',
  subscriptionActive: true,
  activeTeachers: [{ id: 'teacher-1', name: 'Ava Rivers' }],
  activeStudentCount: 24,
  createdAt: '2026-11-18T00:00:00.000Z',
  updatedAt: '2026-11-18T00:00:00.000Z',
};

const releaseOutlineResponse: ReleaseOutlineResponse = {
  modules: [
    {
      id: 'module-id',
      title: 'Module 1',
      position: 1,
      releaseState: 'NONE',
      releasedCount: 0,
      releasableLessonCount: 1,
      lessons: [
        {
          id: 'lesson-id',
          title: 'Lesson 1',
          position: 1,
          audience: 'STUDENT',
          released: false,
          releasedAt: null,
          releasable: true,
        },
      ],
    },
  ],
};

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  return { queryClient, Wrapper };
}

function seedDeliveryQueries(queryClient: QueryClient) {
  queryClient.setQueryData(deliveryKeys.list({ page: 1, limit: 20 }), {
    items: [],
    page: 1,
    limit: 20,
    total: 0,
  });
  queryClient.setQueryData(deliveryKeys.detail('delivery-id'), deliveryResponse);
}

function expectDeliveryQueriesInvalidated(queryClient: QueryClient) {
  expect(queryClient.getQueryState(deliveryKeys.list({ page: 1, limit: 20 }))?.isInvalidated).toBe(
    true,
  );
  expect(queryClient.getQueryState(deliveryKeys.detail('delivery-id'))?.isInvalidated).toBe(true);
}

beforeEach(() => vi.resetAllMocks());

describe('delivery queries', () => {
  it('fetches details only when an ID is supplied', async () => {
    const { Wrapper } = createWrapper();
    const empty = renderHook(() => useDelivery(''), { wrapper: Wrapper });

    expect(empty.result.current.fetchStatus).toBe('idle');
    expect(mockedFetchDelivery).not.toHaveBeenCalled();
    mockedFetchDelivery.mockResolvedValue(deliveryResponse);
    const { result } = renderHook(() => useDelivery('delivery-id'), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(mockedFetchDelivery).toHaveBeenCalledWith('delivery-id');
    expect(result.current.data?.id).toBe('delivery-id');
  });

  it('fetches the release outline only for a supplied delivery ID', async () => {
    const { Wrapper } = createWrapper();
    const empty = renderHook(() => useDeliveryReleaseOutline(''), { wrapper: Wrapper });
    expect(empty.result.current.fetchStatus).toBe('idle');
    expect(mockedFetchDeliveryReleaseOutline).not.toHaveBeenCalled();

    mockedFetchDeliveryReleaseOutline.mockResolvedValue(releaseOutlineResponse);
    const { result } = renderHook(() => useDeliveryReleaseOutline('delivery-id'), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(mockedFetchDeliveryReleaseOutline).toHaveBeenCalledWith('delivery-id');
    expect(result.current.data?.modules).toHaveLength(1);
  });
});

describe('delivery mutations', () => {
  it('invalidates the delivery release outline after lesson and module mutations', async () => {
    mockedReleaseDeliveryLesson.mockResolvedValue({
      lessonId: 'lesson-id',
      released: true,
      releasedAt: '2026-11-24T16:00:00.000Z',
    });
    mockedUnreleaseDeliveryLesson.mockResolvedValue(undefined);
    mockedReleaseDeliveryModule.mockResolvedValue({
      moduleId: 'module-id',
      newlyReleased: 1,
      alreadyReleased: 0,
      skippedNotReleasable: 0,
    });

    const { queryClient, Wrapper } = createWrapper();
    queryClient.setQueryData(
      deliveryReadKeys.releaseOutline('delivery-id'),
      releaseOutlineResponse,
    );
    queryClient.setQueryData(
      deliveryReadKeys.releaseOutline('other-delivery'),
      releaseOutlineResponse,
    );
    const expectReleaseOutlineInvalidation = () => {
      expect(
        queryClient.getQueryState(deliveryReadKeys.releaseOutline('delivery-id'))?.isInvalidated,
      ).toBe(true);
      expect(
        queryClient.getQueryState(deliveryReadKeys.releaseOutline('other-delivery'))?.isInvalidated,
      ).toBe(false);
    };

    const releaseLesson = renderHook(() => useReleaseDeliveryLesson(), { wrapper: Wrapper });
    await act(async () => {
      await releaseLesson.result.current.mutateAsync({
        deliveryId: 'delivery-id',
        lessonId: 'lesson-id',
      });
    });
    expectReleaseOutlineInvalidation();

    queryClient.setQueryData(
      deliveryReadKeys.releaseOutline('delivery-id'),
      releaseOutlineResponse,
    );
    queryClient.setQueryData(
      deliveryReadKeys.releaseOutline('other-delivery'),
      releaseOutlineResponse,
    );
    const unreleaseLesson = renderHook(() => useUnreleaseDeliveryLesson(), { wrapper: Wrapper });
    await act(async () => {
      await unreleaseLesson.result.current.mutateAsync({
        deliveryId: 'delivery-id',
        lessonId: 'lesson-id',
      });
    });
    expectReleaseOutlineInvalidation();

    queryClient.setQueryData(
      deliveryReadKeys.releaseOutline('delivery-id'),
      releaseOutlineResponse,
    );
    queryClient.setQueryData(
      deliveryReadKeys.releaseOutline('other-delivery'),
      releaseOutlineResponse,
    );
    const releaseModule = renderHook(() => useReleaseDeliveryModule(), { wrapper: Wrapper });
    await act(async () => {
      await releaseModule.result.current.mutateAsync({
        deliveryId: 'delivery-id',
        moduleId: 'module-id',
      });
    });
    expectReleaseOutlineInvalidation();
    mockedUnreleaseDeliveryLesson.mockClear();
    mockedUnreleaseDeliveryLesson.mockImplementation((_deliveryId, lessonId) =>
      lessonId === 'failed-lesson' ? Promise.reject(new Error('failed')) : Promise.resolve(),
    );
    queryClient.setQueryData(
      deliveryReadKeys.releaseOutline('delivery-id'),
      releaseOutlineResponse,
    );
    queryClient.setQueryData(
      deliveryReadKeys.releaseOutline('other-delivery'),
      releaseOutlineResponse,
    );
    const unreleaseModule = renderHook(() => useUnreleaseDeliveryModule(), { wrapper: Wrapper });

    let result: Awaited<ReturnType<typeof unreleaseModule.result.current.mutateAsync>> | undefined;
    await act(async () => {
      result = await unreleaseModule.result.current.mutateAsync({
        deliveryId: 'delivery-id',
        lessonIds: ['lesson-id', 'failed-lesson'],
      });
    });

    expect(mockedUnreleaseDeliveryLesson).toHaveBeenCalledTimes(2);
    expect(result?.succeeded).toBe(1);
    expect(result?.failures).toHaveLength(1);
    expect(result?.failures[0]).toEqual(new Error('failed'));
    expect(
      queryClient.getQueryState(deliveryReadKeys.releaseOutline('delivery-id'))?.isInvalidated,
    ).toBe(true);
    expect(
      queryClient.getQueryState(deliveryReadKeys.releaseOutline('other-delivery'))?.isInvalidated,
    ).toBe(false);
  });

  it('refreshes the teacher dashboard numbers after releasing or enrolling', async () => {
    mockedReleaseDeliveryLesson.mockResolvedValue({
      lessonId: 'lesson-id',
      released: true,
      releasedAt: '2026-11-24T16:00:00.000Z',
    });
    mockedEnrollDeliveryStudents.mockResolvedValue({
      enrolled: 1,
      reactivated: 0,
      alreadyEnrolled: 0,
    });
    const { queryClient, Wrapper } = createWrapper();
    const key = teacherDashboardKeys.deliveries();
    const release = renderHook(() => useReleaseDeliveryLesson(), { wrapper: Wrapper });
    const enroll = renderHook(() => useEnrollDeliveryStudents(), { wrapper: Wrapper });

    queryClient.setQueryData(key, []);
    await act(async () => {
      await release.result.current.mutateAsync({ deliveryId: 'd', lessonId: 'lesson-id' });
    });
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);

    queryClient.setQueryData(key, []);
    await act(async () => {
      await enroll.result.current.mutateAsync({ deliveryId: 'd', body: { studentIds: ['s'] } });
    });
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
  });

  it('refetches the delivery after a refused write', async () => {
    mockedReleaseDeliveryLesson.mockRejectedValue(new ApiError(409, 'Delivery not active'));
    const { queryClient, Wrapper } = createWrapper();
    queryClient.setQueryData(deliveryKeys.detail('delivery-id'), deliveryResponse);
    const { result } = renderHook(() => useReleaseDeliveryLesson(), { wrapper: Wrapper });

    await act(async () => {
      await expect(
        result.current.mutateAsync({ deliveryId: 'delivery-id', lessonId: 'lesson-id' }),
      ).rejects.toThrow();
    });

    expect(queryClient.getQueryState(deliveryKeys.detail('delivery-id'))?.isInvalidated).toBe(true);
  });

  it('refetches deliveries after a teacher, status or create change is refused', async () => {
    const refusal = new ApiError(409, 'Refused');
    vi.mocked(assignDeliveryTeacher).mockRejectedValue(refusal);
    vi.mocked(removeDeliveryTeacher).mockRejectedValue(new ApiError(404, 'Not assigned'));
    vi.mocked(updateDeliveryStatus).mockRejectedValue(refusal);
    mockedCreateDelivery.mockRejectedValue(refusal);
    const { queryClient, Wrapper } = createWrapper();
    const usageKey = subscriptionKeys.detail('subscription-id');
    const { result } = renderHook(
      () => ({
        assign: useAssignDeliveryTeacher(),
        remove: useRemoveDeliveryTeacher(),
        status: useUpdateDeliveryStatus(),
        create: useCreateDelivery(),
      }),
      { wrapper: Wrapper },
    );
    const expectRefetchAfter = async (write: () => Promise<unknown>) => {
      seedDeliveryQueries(queryClient);
      queryClient.setQueryData(usageKey, {});
      await act(async () => {
        await expect(write()).rejects.toThrow();
      });
      expectDeliveryQueriesInvalidated(queryClient);
    };
    const teacher = { deliveryId: 'delivery-id', teacherId: 'teacher-1' };

    await expectRefetchAfter(() => result.current.assign.mutateAsync(teacher));
    await expectRefetchAfter(() => result.current.remove.mutateAsync(teacher));
    await expectRefetchAfter(() =>
      result.current.status.mutateAsync({ id: 'delivery-id', status: 'ACTIVE' }),
    );
    expect(queryClient.getQueryState(usageKey)?.isInvalidated).toBe(true);
    await expectRefetchAfter(() =>
      result.current.create.mutateAsync({
        schoolId: 'school-id',
        courseId: 'course-id',
        academicYear: '2026-27',
        label: 'Grade 5 Blue',
      }),
    );
    expect(queryClient.getQueryState(usageKey)?.isInvalidated).toBe(true);
  });

  it('invalidates deliveries and subscription usage after creating a delivery', async () => {
    mockedCreateDelivery.mockResolvedValue(deliveryResponse);
    const { queryClient, Wrapper } = createWrapper();
    seedDeliveryQueries(queryClient);
    queryClient.setQueryData(subscriptionKeys.detail('subscription-id'), {});
    const { result } = renderHook(() => useCreateDelivery(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        schoolId: 'school-id',
        courseId: 'course-id',
        academicYear: '2026-27',
        label: 'Grade 5 Blue',
      });
    });

    expectDeliveryQueriesInvalidated(queryClient);
    expect(
      queryClient.getQueryState(subscriptionKeys.detail('subscription-id'))?.isInvalidated,
    ).toBe(true);
  });

  it('invalidates enrollment lists for every status after enrolling or reactivating', async () => {
    mockedEnrollDeliveryStudents.mockResolvedValue({
      enrolled: 0,
      reactivated: 1,
      alreadyEnrolled: 0,
    });
    const { queryClient, Wrapper } = createWrapper();
    const activeParams = {
      deliveryId: 'delivery-id',
      page: 1,
      limit: 20,
      status: 'ACTIVE' as const,
    };
    const completedParams = {
      deliveryId: 'delivery-id',
      page: 2,
      limit: 20,
      status: 'COMPLETED' as const,
    };
    const otherDeliveryParams = {
      deliveryId: 'other-delivery',
      page: 1,
      limit: 20,
      status: 'ACTIVE' as const,
    };
    for (const params of [activeParams, completedParams, otherDeliveryParams]) {
      queryClient.setQueryData(deliveryKeys.enrollments(params), {
        items: [],
        page: params.page,
        limit: params.limit,
        total: 0,
      });
    }
    // Cards and the picker depend on who is enrolled.
    seedDeliveryQueries(queryClient);
    const pickerKey = deliveryReadKeys.enrollableStudents('delivery-id');
    queryClient.setQueryData(pickerKey, {});
    const { result } = renderHook(() => useEnrollDeliveryStudents(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        deliveryId: 'delivery-id',
        body: { studentIds: ['student-id'] },
      });
    });

    expect(queryClient.getQueryState(deliveryKeys.enrollments(activeParams))?.isInvalidated).toBe(
      true,
    );
    expect(
      queryClient.getQueryState(deliveryKeys.enrollments(completedParams))?.isInvalidated,
    ).toBe(true);
    expect(
      queryClient.getQueryState(deliveryKeys.enrollments(otherDeliveryParams))?.isInvalidated,
    ).toBe(false);
    expectDeliveryQueriesInvalidated(queryClient);
    expect(queryClient.getQueryState(pickerKey)?.isInvalidated).toBe(true);
  });
});
