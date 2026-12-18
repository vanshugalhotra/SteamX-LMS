import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchAllStudentAssignments,
  fetchStudentAssignmentGrades,
  fetchStudentDeliveryOutline,
} from './api/api';
import { useStudentGradeHistory } from './queries';

vi.mock('./api/api', () => ({
  completeStudentLesson: vi.fn(),
  fetchStudentCourses: vi.fn(),
  fetchAllStudentAssignments: vi.fn(),
  fetchStudentAssignmentGrades: vi.fn(),
  fetchStudentDeliveryOutline: vi.fn(),
  fetchStudentDeliveryProgress: vi.fn(),
  fetchStudentLessonAssetAccess: vi.fn(),
  fetchStudentLessonContent: vi.fn(),
  fetchAllStudentCourses: vi.fn(),
  fetchStudentAssignment: vi.fn(),
  submitStudentAssignment: vi.fn(),
}));

const mockedAssignments = vi.mocked(fetchAllStudentAssignments);
const mockedGrades = vi.mocked(fetchStudentAssignmentGrades);
const mockedOutline = vi.mocked(fetchStudentDeliveryOutline);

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
  mockedAssignments.mockResolvedValue([]);
  mockedGrades.mockResolvedValue({ average: null, items: [] });
  mockedOutline.mockImplementation((deliveryId) =>
    Promise.resolve({
      deliveryId,
      course: { id: `course-${deliveryId}`, title: `Course ${deliveryId}` },
      modules: [],
    }),
  );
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
