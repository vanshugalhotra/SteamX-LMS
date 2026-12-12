import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssignmentTemplateSummary } from '../model/types';

const { useAssignmentTemplatesMock, useCoursesMock, useCourseOutlineMock, updateStatusMock } =
  vi.hoisted(() => ({
    useAssignmentTemplatesMock: vi.fn(),
    useCoursesMock: vi.fn(),
    useCourseOutlineMock: vi.fn(),
    updateStatusMock: vi.fn(),
  }));

vi.mock('../queries', () => ({
  useAssignmentTemplates: useAssignmentTemplatesMock,
  useUpdateAssignmentTemplateStatus: () => ({
    mutateAsync: updateStatusMock,
    isPending: false,
  }),
}));
vi.mock('@/features/admin/courses/queries', () => ({
  useCourses: useCoursesMock,
  useCourseOutline: useCourseOutlineMock,
}));
vi.mock('@/features/admin/components/HeaderSlot', () => ({
  HeaderSlot: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import { AssignmentTemplatesPage } from './AssignmentTemplatesPage';

const template: AssignmentTemplateSummary = {
  id: 'template-1',
  courseId: 'course-1',
  moduleId: 'module-1',
  lessonId: 'lesson-1',
  title: 'Light sensor reflection',
  status: 'ACTIVE',
  itemCount: 2,
  itemTypes: ['TEXT', 'FILE_UPLOAD'],
  hasRubric: true,
  allowResubmission: false,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-02T00:00:00.000Z',
};

describe('AssignmentTemplatesPage', () => {
  beforeEach(() => {
    useCoursesMock.mockReturnValue({
      data: { items: [{ id: 'course-1', title: 'Robotics' }], total: 1 },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    useCourseOutlineMock.mockReturnValue({
      data: {
        modules: [
          { id: 'module-1', title: 'Sensors', lessons: [{ id: 'lesson-1', title: 'Light' }] },
        ],
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    useAssignmentTemplatesMock.mockReturnValue({
      data: { items: [template], page: 1, limit: 10, total: 1 },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
  });

  function renderPage() {
    return render(
      <MemoryRouter>
        <AssignmentTemplatesPage />
      </MemoryRouter>,
    );
  }

  it('passes filters and resets dependent filters and pagination', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('combobox', { name: 'Filter by course' }));
    await user.click(await screen.findByRole('option', { name: 'Robotics' }));
    await user.click(screen.getByRole('combobox', { name: 'Filter by module' }));
    await user.click(await screen.findByRole('option', { name: 'Sensors' }));
    await user.click(screen.getByRole('combobox', { name: 'Filter by lesson' }));
    await user.click(await screen.findByRole('option', { name: 'Light' }));
    await user.click(screen.getByRole('button', { name: 'Active' }));
    await waitFor(() => {
      expect(useAssignmentTemplatesMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 1,
          courseId: 'course-1',
          moduleId: 'module-1',
          lessonId: 'lesson-1',
          status: 'ACTIVE',
        }),
      );
    });
    await user.click(screen.getByRole('combobox', { name: 'Filter by course' }));
    await user.clear(screen.getByRole('combobox', { name: 'Filter by course' }));
    expect(screen.getByRole('combobox', { name: 'Filter by module' })).toHaveValue('');
    expect(screen.getByRole('combobox', { name: 'Filter by lesson' })).toHaveValue('');
  });

  it('preserves the selected page until a filter changes, then resets to page one', async () => {
    const user = userEvent.setup();
    useAssignmentTemplatesMock.mockReturnValue({
      data: { items: [template], page: 1, limit: 10, total: 25 },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(useAssignmentTemplatesMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2 }),
    );
    await user.click(screen.getByRole('button', { name: 'Archived' }));
    expect(useAssignmentTemplatesMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, status: 'ARCHIVED' }),
    );
  });

  it('shows results without blueprint or answer-key fields', () => {
    renderPage();
    expect(screen.getByText('Light sensor reflection')).toBeInTheDocument();
    expect(screen.getByText(/Sensors.*Light/)).toBeInTheDocument();
    expect(screen.queryByText(/answer key|blueprint/i)).not.toBeInTheDocument();
  });

  it('links to the create template page', () => {
    renderPage();
    expect(screen.getByRole('link', { name: 'Create assignment template' })).toHaveAttribute(
      'href',
      '/steamx/admin/assignment-templates/new',
    );
  });

  it('disables activation and reactivation when no blueprint items exist', () => {
    useAssignmentTemplatesMock.mockReturnValue({
      data: {
        items: [{ ...template, status: 'DRAFT' as const, itemCount: 0 }],
        page: 1,
        limit: 10,
        total: 1,
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderPage();
    expect(screen.getByRole('button', { name: 'Activate' })).toBeDisabled();
  });

  it('provides edit navigation for existing template rows', () => {
    renderPage();
    expect(screen.getByRole('link', { name: 'Edit Light sensor reflection' })).toHaveAttribute(
      'href',
      '/steamx/admin/assignment-templates/template-1/edit',
    );
    expect(screen.getByRole('link', { name: 'Open Light sensor reflection' })).toHaveAttribute(
      'href',
      '/steamx/admin/assignment-templates/template-1/edit',
    );
  });

  it('shows loading, filtered empty, and retry states', () => {
    useAssignmentTemplatesMock.mockReturnValueOnce({
      data: undefined,
      isPending: true,
      isError: false,
      refetch: vi.fn(),
    });
    const { rerender } = renderPage();
    expect(
      screen.getByRole('status', { name: 'Loading assignment templates' }),
    ).toBeInTheDocument();
    useAssignmentTemplatesMock.mockReturnValue({
      data: { items: [], page: 1, limit: 10, total: 0 },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    rerender(
      <MemoryRouter>
        <AssignmentTemplatesPage />
      </MemoryRouter>,
    );
    expect(screen.getByText('No assignment templates yet.')).toBeInTheDocument();
    useAssignmentTemplatesMock.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      refetch: vi.fn(),
    });
    rerender(
      <MemoryRouter>
        <AssignmentTemplatesPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
