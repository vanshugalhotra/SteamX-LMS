import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import type { ClassSectionListParams } from '../queries';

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
vi.mock('../queries', () => ({
  useClassSections: listMock,
  useClassSection: detailMock,
  useCreateClassSection: () => ({ mutateAsync: createMock, isPending: false }),
  useUpdateClassSection: () => ({ mutateAsync: updateMock, isPending: false }),
  useDeleteClassSection: () => ({ mutate: deleteMock, isPending: false }),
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
  it('keeps the list and its server-backed controls', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.classSections);
    expect(screen.getByRole('heading', { name: 'Class sections' }).closest('section')).toHaveClass(
      'min-h-52',
    );
    expect(screen.getByRole('link', { name: 'Add class section' })).toHaveAttribute(
      'href',
      PATHS.admin.classSectionNew,
    );
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute(
      'href',
      PATHS.admin.classSectionEdit(section.id),
    );
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(listMock).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    await user.click(screen.getByRole('combobox', { name: 'Filter by school' }));
    await user.click(screen.getByRole('option', { name: 'Greenfield' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search class sections' }), 'Grade');
    await waitFor(() => {
      expect(listMock).toHaveBeenLastCalledWith({
        page: 1,
        limit: 10,
        q: 'Grade',
        schoolId: '11111111-1111-4111-8111-111111111111',
      });
    });
  });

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

  it('starts with the school from the link and leaves without asking', async () => {
    const user = userEvent.setup();
    renderPage(`${PATHS.admin.classSectionNew}?schoolId=${section.schoolId}`);

    expect(screen.getByRole('combobox', { name: /^School/ })).toHaveValue('Greenfield');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('heading', { name: 'Class sections' })).toBeInTheDocument();
  });

  it('ignores an inactive school in the link', () => {
    schoolStatus.current = 'INACTIVE';
    renderPage(`${PATHS.admin.classSectionNew}?schoolId=${section.schoolId}`);

    expect(screen.getByRole('combobox', { name: /^School/ })).toHaveValue('');
  });

  it('retains the list error and retry state', async () => {
    listMock.mockReturnValue({ isPending: false, isError: true, refetch: refetchMock });
    renderPage(PATHS.admin.classSections);
    expect(
      screen.getByText(
        'Something went wrong. Please try again, and contact support if it keeps happening.',
      ),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refetchMock).toHaveBeenCalledOnce();
  });

  it('does not show the directory on the create page', () => {
    renderPage(PATHS.admin.classSectionNew);
    expect(
      screen.queryByRole('region', { name: 'Class Section Directory' }),
    ).not.toBeInTheDocument();
  });

  it('renders one responsive directory on edit and filters it by school', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.classSectionEdit(section.id));
    const directory = screen.getByRole('region', { name: 'Class Section Directory' });
    expect(screen.getAllByRole('region', { name: 'Class Section Directory' })).toHaveLength(1);
    expect(directory.parentElement).toHaveClass('xl:sticky', 'xl:overflow-y-auto');
    expect(directory.parentElement?.parentElement).toHaveClass(
      'xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]',
    );
    const form = screen.getByRole('textbox', { name: /Class \(required\)/ }).closest('form');
    const card = form?.parentElement;
    const preview = screen.getByRole('complementary', { name: 'Live preview' });
    expect(card?.parentElement).toBe(preview.parentElement);
    expect(card?.nextElementSibling).toBe(preview);
    expect(card?.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(card?.firstElementChild).toHaveClass('bg-logo-spectrum');
    expect(directory.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(directory.firstElementChild).toHaveClass('bg-logo-spectrum');
    const link = within(directory).getByRole('link', { name: /Grade 8 - A/ });
    expect(link).toHaveAttribute('href', PATHS.admin.classSectionEdit(section.id));
    expect(link).toHaveAttribute('aria-current', 'true');
    expect(within(preview).getByText('Grade 8 - A')).toBeInTheDocument();
    expect(within(preview).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2');
    await user.clear(screen.getByRole('textbox', { name: /Section \(required\)/ }));
    expect(within(preview).getByText('Grade 8 - Section')).toBeInTheDocument();
    expect(within(preview).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('dialog', { name: 'Delete Grade 8 - A?' })).toBeVisible();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(deleteMock).not.toHaveBeenCalled();
    await user.click(
      within(directory).getByRole('combobox', { name: 'Filter directory by school' }),
    );
    await user.click(within(directory).getByRole('option', { name: 'Greenfield' }));
    expect(listMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ schoolId: '11111111-1111-4111-8111-111111111111', page: 1 }),
    );
  });

  it('saves edited values and keeps deletion behind confirmation', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.classSectionEdit(section.id));
    await user.clear(screen.getByRole('textbox', { name: /Section \(required\)/ }));
    await user.type(screen.getByRole('textbox', { name: /Section \(required\)/ }), 'B');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith({
        id: section.id,
        body: { className: 'Grade 8', sectionName: 'B' },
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
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete Grade 8 - A?' });
    expect(dialog).toHaveAccessibleDescription(
      'The class section will be deleted permanently. This cannot be undone.',
    );
    expect(deleteMock).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(deleteMock).toHaveBeenCalledOnce();
    expect(deleteMock.mock.calls[0]?.[0]).toBe(section.id);
  });

  it.each(['loading', 'not found', 'error'])(
    'shows %s inside the grid with the directory',
    async (state) => {
      detailMock.mockReturnValue({
        isPending: state === 'loading',
        error:
          state === 'loading' ? null : new ApiError(state === 'not found' ? 404 : 500, 'Error'),
        refetch: refetchMock,
      });
      renderPage(PATHS.admin.classSectionEdit('missing'));
      expect(
        screen.getByRole('region', { name: 'Class Section Directory' }).parentElement,
      ).toHaveClass('xl:sticky');
      if (state === 'loading')
        expect(screen.getByLabelText('Loading class section')).toHaveClass(
          'motion-safe:animate-pulse',
        );
      if (state === 'not found')
        expect(screen.getByText('Class section not found')).toBeInTheDocument();
      if (state === 'error') {
        await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
        expect(refetchMock).toHaveBeenCalledOnce();
      }
    },
  );
});
