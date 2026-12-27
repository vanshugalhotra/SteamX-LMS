import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  fetchTeacherDashboardAssignments,
  fetchTeacherDashboardDeliveries,
  fetchTeacherDashboardStudentsAttention,
  fetchTeacherDashboardToGrade,
} from './api/api';
import {
  teacherDashboardKeys,
  useTeacherDashboardAssignments,
  useTeacherDashboardDeliveries,
  useTeacherDashboardStudentsAttention,
  useTeacherDashboardToGrade,
} from './queries';

vi.mock('./api/api', () => ({
  fetchTeacherDashboardAssignments: vi.fn(),
  fetchTeacherDashboardDeliveries: vi.fn(),
  fetchTeacherDashboardStudentsAttention: vi.fn(),
  fetchTeacherDashboardToGrade: vi.fn(),
}));

describe('teacher dashboard queries', () => {
  it('loads independent dashboard resources under stable query keys', async () => {
    vi.mocked(fetchTeacherDashboardDeliveries).mockResolvedValue([]);
    vi.mocked(fetchTeacherDashboardToGrade).mockResolvedValue({ total: 0, assignments: [] });
    vi.mocked(fetchTeacherDashboardAssignments).mockResolvedValue({
      dueSoon: { total: 0, items: [] },
      overdue: { total: 0, items: [] },
      drafts: { total: 0, items: [] },
    });
    vi.mocked(fetchTeacherDashboardStudentsAttention).mockResolvedValue({ total: 0, items: [] });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(
      () => ({
        deliveries: useTeacherDashboardDeliveries(),
        toGrade: useTeacherDashboardToGrade(),
        assignments: useTeacherDashboardAssignments(),
        attention: useTeacherDashboardStudentsAttention(),
      }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.deliveries.isSuccess).toBe(true);
      expect(result.current.toGrade.isSuccess).toBe(true);
      expect(result.current.assignments.isSuccess).toBe(true);
      expect(result.current.attention.isSuccess).toBe(true);
    });
    expect(client.getQueryData(teacherDashboardKeys.deliveries())).toEqual([]);
    expect(client.getQueryData(teacherDashboardKeys.toGrade())).toEqual({
      total: 0,
      assignments: [],
    });
    expect(fetchTeacherDashboardAssignments).toHaveBeenCalledOnce();
    expect(fetchTeacherDashboardStudentsAttention).toHaveBeenCalledOnce();
    client.clear();
  });
});
