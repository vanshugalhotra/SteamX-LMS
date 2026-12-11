import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import { buildAssignmentTemplateListSearchParams, fetchAssignmentTemplates } from './api';

vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));

describe('assignment template API', () => {
  beforeEach(() => vi.mocked(apiFetch).mockReset());

  it('builds server-side pagination and filter query parameters', () => {
    expect(
      buildAssignmentTemplateListSearchParams({
        page: 2,
        limit: 10,
        courseId: 'course-1',
        moduleId: 'module-1',
        lessonId: 'lesson-1',
        status: 'ACTIVE',
      }).toString(),
    ).toBe('page=2&limit=10&courseId=course-1&moduleId=module-1&lessonId=lesson-1&status=ACTIVE');
  });

  it('fetches the summary list without requesting blueprint data', async () => {
    vi.mocked(apiFetch).mockResolvedValue({ items: [], page: 1, limit: 10, total: 0 });
    await fetchAssignmentTemplates({ page: 1, limit: 10 });
    expect(apiFetch).toHaveBeenCalledWith('/assignment-templates?page=1&limit=10');
    expect(vi.mocked(apiFetch).mock.calls[0]?.[0]).not.toContain('blueprint');
  });
});
