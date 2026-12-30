import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import { fetchAllTeacherSubmissions, updateDeliveryAssignment } from './api';

vi.mock('@/lib/api-client', () => ({
  apiFetch: vi.fn(),
}));
const mockedApiFetch = vi.mocked(apiFetch);

beforeEach(() => mockedApiFetch.mockReset());

describe('delivery assignment API', () => {
  it('patches only permitted editable metadata', async () => {
    await updateDeliveryAssignment('delivery-1', 'assignment-1', {
      title: 'Updated title',
      description: null,
      dueAt: null,
      allowResubmission: false,
    });
    expect(mockedApiFetch).toHaveBeenCalledWith('/deliveries/delivery-1/assignments/assignment-1', {
      method: 'PATCH',
      body: JSON.stringify({
        title: 'Updated title',
        description: null,
        dueAt: null,
        allowResubmission: false,
      }),
    });
  });

  it('loads the whole class across pages', async () => {
    mockedApiFetch
      .mockResolvedValueOnce({
        items: [
          {
            studentId: 'student-1',
            name: 'Student One',
            steamxId: 'SX-001',
            submissionId: 'submission-1',
            state: 'GRADED',
            submittedAt: '2026-12-01T10:00:00.000Z',
            isLate: false,
            grade: { percent: 90, level: 'A', letter: 'A' },
          },
        ],
        page: 1,
        limit: 100,
        total: 101,
      })
      .mockResolvedValueOnce({
        items: [
          {
            studentId: 'student-2',
            name: 'Student Two',
            steamxId: 'SX-002',
            submissionId: 'submission-2',
            state: 'GRADED',
            submittedAt: '2026-12-01T10:00:00.000Z',
            isLate: false,
            grade: { percent: 80, level: 'B', letter: 'B' },
          },
        ],
        page: 2,
        limit: 100,
        total: 101,
      });

    await expect(fetchAllTeacherSubmissions('delivery-1', 'assignment-1')).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ studentId: 'student-1' }),
        expect.objectContaining({ studentId: 'student-2' }),
      ]),
    );
    expect(mockedApiFetch).toHaveBeenNthCalledWith(
      1,
      '/deliveries/delivery-1/assignments/assignment-1/submissions?page=1&limit=100',
    );
    expect(mockedApiFetch).toHaveBeenNthCalledWith(
      2,
      '/deliveries/delivery-1/assignments/assignment-1/submissions?page=2&limit=100',
    );
  });
});
