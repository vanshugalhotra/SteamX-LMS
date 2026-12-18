import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import { fetchAdminDashboardAttention, fetchAdminDashboardSummary } from './api';

vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));

describe('admin dashboard API', () => {
  beforeEach(() => {
    vi.mocked(apiFetch).mockReset();
  });

  it('fetches the admin summary endpoint', async () => {
    const summary = {
      schoolsWithValidSubscription: 2,
      validSubscriptions: 3,
      activeTeachers: 4,
      activeStudents: 5,
    };
    vi.mocked(apiFetch).mockResolvedValue(summary);

    await expect(fetchAdminDashboardSummary()).resolves.toEqual(summary);
    expect(apiFetch).toHaveBeenCalledWith('/dashboard/admin/summary');
  });

  it('fetches the admin attention endpoint without changing its totals or item lists', async () => {
    const attention = {
      expiringSubscriptions: { total: 25, items: [] },
      recentlyExpired: { total: 2, items: [{ subscriptionId: 'sub-1' }] },
      setupIncomplete: { total: 0, items: [] },
      deliveryCapReached: { total: 0, items: [] },
      problemAssets: { total: 0, items: [] },
      storageCleanup: { pending: 3, oldestQueuedAt: '2026-12-17T10:00:00.000Z' },
    };
    vi.mocked(apiFetch).mockResolvedValue(attention);

    await expect(fetchAdminDashboardAttention()).resolves.toEqual(attention);
    expect(apiFetch).toHaveBeenCalledWith('/dashboard/admin/attention');
  });
});
