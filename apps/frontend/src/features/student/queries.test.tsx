import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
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
      course: {
        id: `course-${deliveryId}`,
        title: `Course ${deliveryId}`,
        thumbnail: { key: null },
      },
      modules: [],
    }),
  );
  mockedDashboardCourses.mockResolvedValue([]);
  mockedDashboardAssignments.mockResolvedValue({ total: 0, items: [] });
  mockedDashboardGrades.mockResolvedValue({ items: [] });
});

describe('student dashboard queries', () => {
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
