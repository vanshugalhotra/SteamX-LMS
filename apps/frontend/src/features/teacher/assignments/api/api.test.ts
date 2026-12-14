import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import {
  buildDeliveryAssignmentListSearchParams,
  createDeliveryAssignment,
  deleteDeliveryAssignment,
  fetchAllDeliveryAssignments,
  fetchDeliveryAssignment,
  fetchDeliveryAssignments,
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
    await createDeliveryAssignment('delivery-1', {
      title: 'Lab follow-up',
      description: 'Complete the reflection',
      dueAt: '2026-12-20T10:00:00.000Z',
      lessonId: 'lesson-1',
      blueprint: { items: [], rubric: null, allowResubmission: true },
    });
    expect(mockedApiFetch).toHaveBeenCalledWith('/deliveries/delivery-1/assignments', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Lab follow-up',
        description: 'Complete the reflection',
        dueAt: '2026-12-20T10:00:00.000Z',
        lessonId: 'lesson-1',
        blueprint: { items: [], rubric: null, allowResubmission: true },
      }),
    });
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
});
