import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import type { ClassSectionListParams } from '@/features/class-sections/queries';

const { listMock, detailMock, refetchMock, createMock, updateMock, deleteMock } = vi.hoisted(
  () => ({
    listMock: vi.fn(),
    detailMock: vi.fn(),
    refetchMock: vi.fn(),
    createMock: vi.fn(),
    updateMock: vi.fn(),
    deleteMock: vi.fn(),
  }),
);

const schoolStatus = vi.hoisted(() => ({ current: 'ACTIVE' }));
vi.mock('@/features/class-sections/queries', () => ({
  useClassSections: listMock,
  useClassSection: detailMock,
  useCreateClassSection: () => ({ mutateAsync: createMock, isPending: false }),
  useUpdateClassSection: () => ({ mutateAsync: updateMock, isPending: false }),
  useDeleteClassSection: () => ({ mutateAsync: deleteMock }),
}));
vi.mock('../../schools/queries', () => ({
  useSchool: (id: string) => ({
    data: id ? { id, name: 'Greenfield', status: schoolStatus.current } : undefined,
    isLoading: false,
  }),
  useSchoolNames: () => new Map([['11111111-1111-4111-8111-111111111111', 'Greenfield']]),
  useSchoolSearch: () => ({
    options: [{ value: '11111111-1111-4111-8111-111111111111', label: 'Greenfield' }],
    isPending: false,
    isError: false,
  }),
  useAnySchoolSearch: () => ({
    options: [{ value: '11111111-1111-4111-8111-111111111111', label: 'Greenfield' }],
    isPending: false,
    isError: false,
  }),
}));

import { ClassSectionCreatePage } from './ClassSectionCreatePage';
import { ClassSectionEditPage } from './ClassSectionEditPage';
import { ClassSectionsPage } from './ClassSectionsPage';

const section = {
  id: 'section-1',
  schoolId: '11111111-1111-4111-8111-111111111111',
  className: 'Grade 8',
  sectionName: 'A',
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
};

function classSectionRoutes(path: string) {
  return (
    <TestRouter initialEntries={[path]}>
      <Routes>
        <Route path={PATHS.admin.classSections} element={<ClassSectionsPage />} />
        <Route path={PATHS.admin.classSectionNew} element={<ClassSectionCreatePage />} />
        <Route path={PATHS.admin.classSectionEdit(':id')} element={<ClassSectionEditPage />} />
      </Routes>
    </TestRouter>
  );
}

function renderPage(path: string) {
  return render(classSectionRoutes(path));
}

beforeEach(() => {
  schoolStatus.current = 'ACTIVE';
  vi.clearAllMocks();
  listMock.mockImplementation((params: ClassSectionListParams) => ({
    data: { items: [section], page: params.page, limit: params.limit, total: 15 },
    isPending: false,
    isError: false,
    refetch: refetchMock,
  }));
  detailMock.mockReturnValue({
    data: section,
    isPending: false,
    error: null,
    refetch: refetchMock,
  });
});

describe('Class section pages', () => {
  it('previews create fields and submits the existing default-section payload', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.classSectionNew);
    const preview = screen.getByRole('complementary', { name: 'Live preview' });
    const progress = within(preview).getByRole('progressbar', {
      name: 'Required fields completed',
    });
    expect(progress).toHaveAttribute('aria-valuenow', '0');
    expect(progress).toHaveAttribute('aria-valuemax', '2');
    await user.type(screen.getByRole('textbox', { name: /Class \(required\)/ }), 'Grade 8');
    await user.click(screen.getByRole('combobox', { name: /^School/ }));
    await user.click(screen.getByRole('option', { name: 'Greenfield' }));
    expect(within(preview).getByText('Grade 8 - All')).toBeInTheDocument();
    expect(within(preview).getByText('Greenfield')).toBeInTheDocument();
    expect(progress).toHaveAttribute('aria-valuenow', '2');
    await user.click(screen.getByRole('button', { name: 'Add class section' }));
    await waitFor(() => {
      expect(createMock).toHaveBeenCalledWith({
        schoolId: '11111111-1111-4111-8111-111111111111',
        className: 'Grade 8',
      });
    });
  });

  it('keeps typed text when a background refetch fails', async () => {
    const user = userEvent.setup();
    const path = PATHS.admin.classSectionEdit(section.id);
    const view = renderPage(path);
    const name = screen.getByRole('textbox', { name: /Section \(required\)/ });
    await user.type(name, 'B');
    detailMock.mockReturnValue({
      data: section,
      isPending: false,
      error: new ApiError(500, 'Error'),
      refetch: refetchMock,
    });
    view.rerender(classSectionRoutes(path));
    await user.type(name, 'C');
    expect(name).toBeInTheDocument();
    expect(name).toHaveValue('ABC');
  });

  it('keeps a rename made elsewhere when only the other name is edited', async () => {
    const user = userEvent.setup();
    const path = PATHS.admin.classSectionEdit(section.id);
    const view = renderPage(path);
    const name = screen.getByRole('textbox', { name: /^Class/ });
    await user.type(name, 'A');
    detailMock.mockReturnValue({
      data: { ...section, sectionName: 'B' },
      isPending: false,
      error: null,
      refetch: refetchMock,
    });
    view.rerender(classSectionRoutes(path));
    await user.type(name, '1');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith({
        id: section.id,
        body: { className: 'Grade 8A1', sectionName: 'B' },
      });
    });
  });

  it('requires confirmation before deleting', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.classSectionEdit(section.id));
    await user.click(screen.getByRole('button', { name: 'Delete class section' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete “Grade 8 - A”?' });
    expect(dialog).toHaveAccessibleDescription(
      'Only a class section with no students can be deleted. This cannot be undone.',
    );
    expect(deleteMock).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(deleteMock).toHaveBeenCalledOnce();
    expect(deleteMock.mock.calls[0]?.[0]).toBe(section.id);
  });
});
