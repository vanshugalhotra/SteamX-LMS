import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import {
  buildDeliveryAssignmentListSearchParams,
  fetchAllDeliveryAssignments,
  fetchDeliveryAssignment,
  fetchDeliveryAssignments,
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
});
