import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import {
  createAssignmentTemplate,
  updateAssignmentTemplate,
  updateAssignmentTemplateStatus,
} from './api';
import {
  buildAssignmentTemplateListSearchParams,
  fetchAssignmentDefaults,
  fetchAssignmentTemplates,
} from '@/features/assignments/api/api';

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

  it('sends the create payload without an empty anchor', async () => {
    vi.mocked(apiFetch).mockResolvedValue({ id: 'template-1' });
    await createAssignmentTemplate({
      courseId: 'course-1',
      lessonId: 'lesson-1',
      title: 'Reflection',
      description: null,
    });
    expect(apiFetch).toHaveBeenCalledWith('/assignment-templates', {
      method: 'POST',
      body: JSON.stringify({
        courseId: 'course-1',
        lessonId: 'lesson-1',
        title: 'Reflection',
        description: null,
      }),
    });
  });

  it('sends only editable fields when saving a draft', async () => {
    vi.mocked(apiFetch).mockResolvedValue({ id: 'template-1' });
    await updateAssignmentTemplate('template-1', { title: 'Updated', description: null });
    expect(apiFetch).toHaveBeenCalledWith('/assignment-templates/template-1', {
      method: 'PATCH',
      body: JSON.stringify({ title: 'Updated', description: null }),
    });
  });

  it('fetches server-owned assignment defaults', async () => {
    vi.mocked(apiFetch).mockResolvedValue({ limits: { maxItems: 50 } });
    await fetchAssignmentDefaults();
    expect(apiFetch).toHaveBeenCalledWith('/assignments/defaults');
  });

  it('changes assignment template lifecycle status', async () => {
    vi.mocked(apiFetch).mockResolvedValue({ id: 'template-1', status: 'ACTIVE' });
    await updateAssignmentTemplateStatus('template-1', 'ACTIVE');
    expect(apiFetch).toHaveBeenCalledWith('/assignment-templates/template-1/status', {
      method: 'PATCH',
      body: JSON.stringify({ status: 'ACTIVE' }),
    });
  });

  it('preserves rubric and resubmission while patching a blueprint', async () => {
    vi.mocked(apiFetch).mockResolvedValue({ id: 'template-1' });
    await updateAssignmentTemplate('template-1', {
      blueprint: {
        items: [
          {
            type: 'TEXT',
            prompt: 'Describe the result',
            config: { maxLength: 1000 },
          },
        ],
        rubric: [{ name: 'Existing', description: null }],
        allowResubmission: true,
      },
    });
    expect(apiFetch).toHaveBeenCalledWith('/assignment-templates/template-1', {
      method: 'PATCH',
      body: JSON.stringify({
        blueprint: {
          items: [
            {
              type: 'TEXT',
              prompt: 'Describe the result',
              config: { maxLength: 1000 },
            },
          ],
          rubric: [{ name: 'Existing', description: null }],
          allowResubmission: true,
        },
      }),
    });
  });
});
