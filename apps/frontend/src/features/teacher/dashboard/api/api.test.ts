import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import {
  fetchTeacherDashboardAssignments,
  fetchTeacherDashboardDeliveries,
  fetchTeacherDashboardStudentsAttention,
  fetchTeacherDashboardToGrade,
} from './api';

vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));

describe('teacher dashboard API', () => {
  beforeEach(() => {
    vi.mocked(apiFetch).mockReset();
  });

  it('fetches delivery metrics without changing the server response', async () => {
    const deliveries = [
      {
        deliveryId: 'delivery-1',
        enrolledStudents: 12,
        averageProgressPercent: 86,
        releasedLessons: 2,
        totalLessons: 4,
        ungradedSubmissions: 3,
        releaseNudge: 'RUNNING_OUT',
        subscriptionEndsOn: '2026-12-29',
      },
    ];
    vi.mocked(apiFetch).mockResolvedValue(deliveries);

    await expect(fetchTeacherDashboardDeliveries()).resolves.toBe(deliveries);
    expect(apiFetch).toHaveBeenCalledWith('/dashboard/teacher/deliveries');
  });

  it('preserves reported totals and bounded grading items', async () => {
    const response = { total: 14, items: [{ submissionId: 'submission-1', isLate: true }] };
    vi.mocked(apiFetch).mockResolvedValue(response);

    await expect(fetchTeacherDashboardToGrade()).resolves.toBe(response);
    expect(apiFetch).toHaveBeenCalledWith('/dashboard/teacher/to-grade');
  });

  it('fetches assignment categories from their dashboard endpoint', async () => {
    const response = {
      dueSoon: { total: 11, items: [{ assignmentId: 'due-1' }] },
      overdue: { total: 12, items: [] },
      drafts: { total: 6, items: [] },
    };
    vi.mocked(apiFetch).mockResolvedValue(response);

    await expect(fetchTeacherDashboardAssignments()).resolves.toBe(response);
    expect(apiFetch).toHaveBeenCalledWith('/dashboard/teacher/assignments');
  });

  it('fetches server-provided student attention details', async () => {
    const response = {
      total: 3,
      items: [
        {
          studentId: 'student-1',
          reason: 'INACTIVE',
          lastActivityAt: '2026-12-01T10:00:00.000Z',
          overdueCount: null,
        },
      ],
    };
    vi.mocked(apiFetch).mockResolvedValue(response);

    await expect(fetchTeacherDashboardStudentsAttention()).resolves.toBe(response);
    expect(apiFetch).toHaveBeenCalledWith('/dashboard/teacher/students-attention');
  });
});
