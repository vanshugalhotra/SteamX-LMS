import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import {
  buildDeliveryAssignmentListSearchParams,
  createDeliveryAssignment,
  createDeliveryAssignmentFromTemplate,
  deleteDeliveryAssignment,
  fetchAllDeliveryAssignments,
  fetchDeliveryAssignment,
  fetchDeliveryAssignments,
  buildTeacherSubmissionListSearchParams,
  fetchTeacherSubmission,
  fetchTeacherSubmissionFileDownload,
  fetchTeacherSubmissions,
  fetchAllTeacherSubmissions,
  gradeTeacherSubmission,
  publishDeliveryAssignment,
  unpublishDeliveryAssignment,
  updateDeliveryAssignment,
} from './api';

vi.mock('@/lib/api-client', () => ({
  apiFetch: vi.fn(),
}));
const mockedApiFetch = vi.mocked(apiFetch);

beforeEach(() => mockedApiFetch.mockReset());

describe('delivery assignment API', () => {
  it('builds server-side pagination and status parameters', () => {
    expect(
      buildDeliveryAssignmentListSearchParams({
        page: 3,
        limit: 20,
        status: 'PUBLISHED',
      }).toString(),
    ).toBe('page=3&limit=20&status=PUBLISHED');
  });

  it('fetches the paginated delivery assignment list', async () => {
    mockedApiFetch.mockResolvedValue({ items: [], page: 1, limit: 20, total: 0 });
    await fetchDeliveryAssignments('delivery-1', { page: 2, limit: 20, status: 'DRAFT' });
    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/deliveries/delivery-1/assignments?page=2&limit=20&status=DRAFT',
    );
  });

  it('fetches a delivery assignment detail', async () => {
    await fetchDeliveryAssignment('delivery-1', 'assignment-1');
    expect(mockedApiFetch).toHaveBeenCalledWith('/deliveries/delivery-1/assignments/assignment-1');
  });

  it('loads every assignment page for a delivery', async () => {
    mockedApiFetch
      .mockResolvedValueOnce({ items: [{ id: 'assignment-1' }], page: 1, limit: 100, total: 101 })
      .mockResolvedValueOnce({ items: [{ id: 'assignment-2' }], page: 2, limit: 100, total: 101 });

    await expect(fetchAllDeliveryAssignments('delivery-1')).resolves.toHaveLength(2);
    expect(mockedApiFetch).toHaveBeenNthCalledWith(
      2,
      '/deliveries/delivery-1/assignments?page=2&limit=100',
    );
  });

  it('creates a direct assignment with direct API parameters', async () => {
    const id = '550e8400-e29b-41d4-a716-446655440002';
    await createDeliveryAssignment('delivery-1', {
      id,
      title: 'Lab follow-up',
      description: 'Complete the reflection',
      dueAt: '2026-12-20T10:00:00.000Z',
      lessonId: 'lesson-1',
      blueprint: { items: [], rubric: null, allowResubmission: true },
    });
    expect(mockedApiFetch).toHaveBeenCalledWith('/deliveries/delivery-1/assignments', {
      method: 'POST',
      body: JSON.stringify({
        id,
        title: 'Lab follow-up',
        description: 'Complete the reflection',
        dueAt: '2026-12-20T10:00:00.000Z',
        lessonId: 'lesson-1',
        blueprint: { items: [], rubric: null, allowResubmission: true },
      }),
    });
  });

  it('creates a template copy with only supported overrides', async () => {
    await createDeliveryAssignmentFromTemplate('delivery-1', {
      templateId: 'template-1',
      title: 'Adjusted assignment',
      dueAt: '2026-12-20T10:00:00.000Z',
      allowResubmission: true,
      rubric: [
        { name: 'Knowledge', description: null },
        { name: 'Thinking', description: null },
        { name: 'Application', description: null },
        { name: 'Communication', description: null },
      ],
    });
    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/deliveries/delivery-1/assignments/from-template',
      {
        method: 'POST',
        body: JSON.stringify({
          templateId: 'template-1',
          title: 'Adjusted assignment',
          dueAt: '2026-12-20T10:00:00.000Z',
          allowResubmission: true,
          rubric: [
            { name: 'Knowledge', description: null },
            { name: 'Thinking', description: null },
            { name: 'Application', description: null },
            { name: 'Communication', description: null },
          ],
        }),
      },
    );
  });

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
  it('publishes an assignment at the lifecycle endpoint', async () => {
    await publishDeliveryAssignment('delivery-1', 'assignment-1');
    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/deliveries/delivery-1/assignments/assignment-1/publish',
      { method: 'POST' },
    );
  });

  it('unpublishes an assignment at the lifecycle endpoint', async () => {
    await unpublishDeliveryAssignment('delivery-1', 'assignment-1');
    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/deliveries/delivery-1/assignments/assignment-1/unpublish',
      { method: 'POST' },
    );
  });

  it('deletes an unused assignment at the assignment endpoint', async () => {
    await deleteDeliveryAssignment('delivery-1', 'assignment-1');
    expect(mockedApiFetch).toHaveBeenCalledWith('/deliveries/delivery-1/assignments/assignment-1', {
      method: 'DELETE',
    });
  });

  it('builds server-side submission filters and pagination', () => {
    expect(
      buildTeacherSubmissionListSearchParams({
        page: 2,
        limit: 20,
        state: 'GRADED',
      }).toString(),
    ).toBe('page=2&limit=20&state=GRADED');
  });

  it('fetches submission roster detail and authorized download URL', async () => {
    await fetchTeacherSubmissions('delivery-1', 'assignment-1', {
      page: 1,
      limit: 20,
      state: 'SUBMITTED',
    });
    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/deliveries/delivery-1/assignments/assignment-1/submissions?page=1&limit=20&state=SUBMITTED',
    );

    await fetchTeacherSubmission('delivery-1', 'assignment-1', 'submission-1');
    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/deliveries/delivery-1/assignments/assignment-1/submissions/submission-1',
    );

    await fetchTeacherSubmissionFileDownload(
      'delivery-1',
      'assignment-1',
      'submission-1',
      'file-1',
    );
    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/deliveries/delivery-1/assignments/assignment-1/submissions/submission-1/files/file-1/download',
    );
  });

  it('loads all pages of graded submissions for a complete class average', async () => {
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

    await expect(
      fetchAllTeacherSubmissions('delivery-1', 'assignment-1', 'GRADED'),
    ).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ studentId: 'student-1' }),
        expect.objectContaining({ studentId: 'student-2' }),
      ]),
    );
    expect(mockedApiFetch).toHaveBeenNthCalledWith(
      1,
      '/deliveries/delivery-1/assignments/assignment-1/submissions?page=1&limit=100&state=GRADED',
    );
    expect(mockedApiFetch).toHaveBeenNthCalledWith(
      2,
      '/deliveries/delivery-1/assignments/assignment-1/submissions?page=2&limit=100&state=GRADED',
    );
  });

  it('returns a teacher grade through the existing submission grade endpoint', async () => {
    await gradeTeacherSubmission('delivery-1', 'assignment-1', 'submission-1', {
      submittedAt: '2026-12-19T10:15:00.000Z',
      level: '4',
      feedback: 'Clear work.',
    });
    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/deliveries/delivery-1/assignments/assignment-1/submissions/submission-1/grade',
      {
        method: 'PUT',
        body: JSON.stringify({
          submittedAt: '2026-12-19T10:15:00.000Z',
          level: '4',
          feedback: 'Clear work.',
        }),
      },
    );
  });
});
