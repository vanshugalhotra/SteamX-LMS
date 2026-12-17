import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import {
  buildAssignmentTemplateListSearchParams,
  fetchAllActiveAssignmentTemplates,
  fetchAssignmentTemplate,
} from './api';

vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));

describe('shared assignment read API', () => {
  beforeEach(() => vi.mocked(apiFetch).mockReset());

  it('builds a course- and status-scoped template query', () => {
    expect(
      buildAssignmentTemplateListSearchParams({
        page: 1,
        limit: 100,
        courseId: 'course-1',
        status: 'ACTIVE',
      }).toString(),
    ).toBe('page=1&limit=100&courseId=course-1&status=ACTIVE');
  });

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

  it('fetches a selected template blueprint from the visible detail endpoint', async () => {
    await fetchAssignmentTemplate('template-1');
    expect(apiFetch).toHaveBeenCalledWith('/assignment-templates/template-1');
  });
});
