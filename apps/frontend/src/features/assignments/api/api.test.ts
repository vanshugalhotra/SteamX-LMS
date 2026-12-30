import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import { fetchAllActiveAssignmentTemplates } from './api';

vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));

describe('shared assignment read API', () => {
  beforeEach(() => vi.mocked(apiFetch).mockReset());

  it('fetches all pages with the active course filter', async () => {
    vi.mocked(apiFetch)
      .mockResolvedValueOnce({ items: [{ id: 'template-1' }], page: 1, limit: 100, total: 101 })
      .mockResolvedValueOnce({ items: [{ id: 'template-2' }], page: 2, limit: 100, total: 101 });

    await expect(fetchAllActiveAssignmentTemplates('course-1')).resolves.toEqual([
      { id: 'template-1' },
      { id: 'template-2' },
    ]);
    expect(apiFetch).toHaveBeenNthCalledWith(
      1,
      '/assignment-templates?page=1&limit=100&courseId=course-1&status=ACTIVE',
    );
    expect(apiFetch).toHaveBeenNthCalledWith(
      2,
      '/assignment-templates?page=2&limit=100&courseId=course-1&status=ACTIVE',
    );
  });
});
