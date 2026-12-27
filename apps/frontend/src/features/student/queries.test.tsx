import type { ReactNode } from 'react';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchAllStudentAssignments,
  fetchStudentDashboardAssignments,
  fetchStudentDashboardCourses,
  fetchStudentDashboardRecentGrades,
  fetchStudentAssignmentGrades,
  fetchStudentDeliveryOutline,
} from './api/api';
import {
  studentAssignmentKeys,
  studentDashboardKeys,
  studentGradeKeys,
  useCompleteStudentLesson,
  useSubmitStudentAssignment,
  useStudentDashboardAssignments,
  useStudentDashboardCourses,
  useStudentDashboardRecentGrades,
  useStudentGradeHistory,
} from './queries';

vi.mock('./api/api', () => ({
  completeStudentLesson: vi.fn(),
  fetchAllStudentAssignments: vi.fn(),
  fetchStudentDashboardCourses: vi.fn(),
  fetchStudentDashboardAssignments: vi.fn(),
  fetchStudentDashboardRecentGrades: vi.fn(),
  fetchStudentAssignmentGrades: vi.fn(),
  fetchStudentDeliveryOutline: vi.fn(),
  fetchStudentLessonAssetAccess: vi.fn(),
  fetchStudentLessonContent: vi.fn(),
  fetchAllStudentCourses: vi.fn(),
  fetchStudentAssignment: vi.fn(),
  submitStudentAssignment: vi.fn(),
}));

const mockedAssignments = vi.mocked(fetchAllStudentAssignments);
const mockedGrades = vi.mocked(fetchStudentAssignmentGrades);
const mockedOutline = vi.mocked(fetchStudentDeliveryOutline);
const mockedDashboardCourses = vi.mocked(fetchStudentDashboardCourses);
const mockedDashboardAssignments = vi.mocked(fetchStudentDashboardAssignments);
const mockedDashboardGrades = vi.mocked(fetchStudentDashboardRecentGrades);

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  return { Wrapper, queryClient };
}

beforeEach(() => {
  mockedAssignments.mockReset();
  mockedGrades.mockReset();
  mockedOutline.mockReset();
  mockedDashboardCourses.mockReset();
  mockedDashboardAssignments.mockReset();
  mockedDashboardGrades.mockReset();
  mockedAssignments.mockResolvedValue([]);
  mockedGrades.mockResolvedValue({ average: null, items: [] });
  mockedOutline.mockImplementation((deliveryId) =>
    Promise.resolve({
      deliveryId,
      course: { id: `course-${deliveryId}`, title: `Course ${deliveryId}` },
      modules: [],
    }),
  );
  mockedDashboardCourses.mockResolvedValue([]);
  mockedDashboardAssignments.mockResolvedValue({ total: 0, items: [] });
  mockedDashboardGrades.mockResolvedValue({ items: [] });
});

describe('useStudentGradeHistory', () => {
  it('loads grades, assignment states, and outline only for the selected delivery', async () => {
    const { Wrapper, queryClient } = createWrapper();
    const { result, rerender } = renderHook(
      ({ deliveryId }) => useStudentGradeHistory(deliveryId),
      { initialProps: { deliveryId: 'delivery-1' }, wrapper: Wrapper },
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(mockedGrades).toHaveBeenCalledWith('delivery-1');
    expect(mockedAssignments).toHaveBeenCalledWith('delivery-1');
    expect(mockedOutline).toHaveBeenCalledWith('delivery-1');

    rerender({ deliveryId: 'delivery-2' });
    await waitFor(() => {
      expect(result.current.data?.outline.deliveryId).toBe('delivery-2');
    });
    expect(mockedGrades).toHaveBeenCalledWith('delivery-2');
    expect(mockedAssignments).toHaveBeenCalledWith('delivery-2');
    expect(mockedOutline).toHaveBeenCalledWith('delivery-2');
    queryClient.clear();
  });

  it('does not request a delivery until an active course is selected', () => {
    const { Wrapper, queryClient } = createWrapper();
    renderHook(() => useStudentGradeHistory('delivery-inactive', false), { wrapper: Wrapper });

    expect(mockedGrades).not.toHaveBeenCalled();
    expect(mockedAssignments).not.toHaveBeenCalled();
    expect(mockedOutline).not.toHaveBeenCalled();
    queryClient.clear();
  });
});

describe('student dashboard queries', () => {
  it('loads each dashboard resource with its own query and endpoint function', async () => {
    const { Wrapper, queryClient } = createWrapper();
    const { result } = renderHook(
      () => ({
        courses: useStudentDashboardCourses(),
        assignments: useStudentDashboardAssignments(),
        grades: useStudentDashboardRecentGrades(),
      }),
      { wrapper: Wrapper },
    );

    await waitFor(() => {
      expect(result.current.courses.isSuccess).toBe(true);
      expect(result.current.assignments.isSuccess).toBe(true);
      expect(result.current.grades.isSuccess).toBe(true);
    });
    expect(mockedDashboardCourses).toHaveBeenCalledOnce();
    expect(mockedDashboardAssignments).toHaveBeenCalledOnce();
    expect(mockedDashboardGrades).toHaveBeenCalledOnce();
    expect(result.current.courses.data).toEqual([]);
    expect(result.current.assignments.data).toEqual({ total: 0, items: [] });
    expect(result.current.grades.data).toEqual({ items: [] });
    queryClient.clear();
  });

  it('reloads new grades when the student returns to the tab', async () => {
    const { Wrapper, queryClient } = createWrapper();
    // The app turns this off by default.
    queryClient.setDefaultOptions({
      queries: { retry: false, staleTime: 30_000, refetchOnWindowFocus: false },
    });
    const { result } = renderHook(() => useStudentDashboardRecentGrades(), { wrapper: Wrapper });
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    await waitFor(() => {
      expect(mockedDashboardGrades).toHaveBeenCalledTimes(2);
    });
    focusManager.setFocused(undefined);
    queryClient.clear();
  });

  it('invalidates dashboard data after completing a lesson', async () => {
    const { Wrapper, queryClient } = createWrapper();
    const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(() => useCompleteStudentLesson(), { wrapper: Wrapper });

    await result.current.mutateAsync({ deliveryId: 'delivery-1', lessonId: 'lesson-1' });

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: studentDashboardKeys.all,
    });
    queryClient.clear();
  });

  it('reloads the dashboard, assignments and grades after submitting an assignment', async () => {
    const { Wrapper, queryClient } = createWrapper();
    const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(() => useSubmitStudentAssignment(), { wrapper: Wrapper });

    await result.current.mutateAsync({
      deliveryId: 'delivery-1',
      assignmentId: 'assignment-1',
      payload: { answers: [] },
    });

    for (const queryKey of [
      studentDashboardKeys.all,
      studentAssignmentKeys.all,
      studentGradeKeys.all,
    ]) {
      expect(invalidateQueries).toHaveBeenCalledWith({ queryKey });
    }
    queryClient.clear();
  });
});
