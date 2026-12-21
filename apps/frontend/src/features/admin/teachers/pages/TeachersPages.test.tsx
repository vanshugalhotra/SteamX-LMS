import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import type { CreateTeacherPayload, User, UserListParams } from '../../users/model/types';

const { useUsersMock, useUserMock, refetchMock, createMock, toastMessageMock } = vi.hoisted(() => ({
  useUsersMock: vi.fn(),
  useUserMock: vi.fn(),
  refetchMock: vi.fn(),
  createMock: vi.fn<(payload: CreateTeacherPayload) => Promise<unknown>>(),
  toastMessageMock: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), message: toastMessageMock },
}));
vi.mock('../../users/queries', () => ({
  useUsers: useUsersMock,
  useUser: useUserMock,
  useCreateTeacher: () => ({ mutateAsync: createMock, isPending: false }),
  useUpdateUser: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateUserStatus: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useRenameSteamxId: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('../../schools/queries', () => ({
  useSchoolNames: () => new Map([['school-1', 'Greenfield']]),
  useSchoolSearch: () => ({
    options: [{ value: 'school-1', label: 'Greenfield' }],
    isPending: false,
    isError: false,
  }),
  useAnySchoolSearch: () => ({
    options: [{ value: 'school-1', label: 'Greenfield' }],
    isPending: false,
    isError: false,
  }),
}));
vi.mock('@/features/admin/components/HeaderSlot', () => ({
  HeaderSlot: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

import { TeacherCreatePage } from './TeacherCreatePage';
import { TeacherEditPage } from './TeacherEditPage';
import { TeachersPage } from './TeachersPage';

const teacher: User = {
  id: 'teacher-1',
  steamxId: 'T-001',
  name: 'Alex Teacher',
  email: 'alex@school.edu',
  status: 'ACTIVE',
  role: { key: 'teacher', name: 'Teacher' },
  userType: 'SCHOOL_STAFF',
  schoolId: 'school-1',
  createdAt: '2026-10-01T00:00:00.000Z',
  mustChangePassword: false,
  profile: { primaryAssignment: 'Science' },
};

function renderPage(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={PATHS.admin.teachers} element={<TeachersPage />} />
        <Route path={PATHS.admin.teacherNew} element={<TeacherCreatePage />} />
        <Route path={PATHS.admin.teacherEdit(':id')} element={<TeacherEditPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useUsersMock.mockImplementation((params: UserListParams) => ({
    data: { items: [teacher], page: params.page, limit: params.limit, total: 15 },
    isPending: false,
    isError: false,
    refetch: refetchMock,
  }));
  useUserMock.mockReturnValue({
    data: teacher,
    isPending: false,
    error: null,
    refetch: refetchMock,
  });
});

describe('Teachers pages', () => {
  it('keeps list search, school and status filters, pagination, and actions server-backed', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.teachers);

    expect(screen.getByRole('heading', { name: 'Teachers' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Teachers' }).closest('section')).toHaveClass(
      'min-h-52',
    );
    expect(screen.getByRole('link', { name: 'Add teacher' })).toHaveAttribute(
      'href',
      PATHS.admin.teacherNew,
    );
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute(
      'href',
      PATHS.admin.teacherEdit(teacher.id),
    );
    expect(screen.queryByText('Delivery assignments')).not.toBeInTheDocument();
    expect(screen.queryByText('Primary assignment')).not.toBeInTheDocument();
    expect(useUsersMock).toHaveBeenCalledTimes(1);
    expect(useUsersMock).toHaveBeenCalledWith(expect.objectContaining({ limit: 10 }));

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(useUsersMock).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    await user.click(screen.getByRole('button', { name: 'Inactive' }));
    expect(screen.getByRole('button', { name: 'Inactive' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(useUsersMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, status: 'INACTIVE' }),
    );
    await user.click(screen.getByRole('combobox', { name: 'Filter by school' }));
    await user.click(screen.getByRole('option', { name: 'Greenfield' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search teachers' }), 'Alex');
    await waitFor(() => {
      expect(useUsersMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 1,
          q: 'Alex',
          role: 'teacher',
          status: 'INACTIVE',
          schoolId: 'school-1',
        }),
      );
    });
  });

  it('retains the list error and retry state', async () => {
    useUsersMock.mockReturnValue({ isPending: false, isError: true, refetch: refetchMock });
    const user = userEvent.setup();
    renderPage(PATHS.admin.teachers);

    expect(
      screen.getByText("We couldn't load the teachers. Please try again."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refetchMock).toHaveBeenCalledOnce();
  });

  it('updates the live preview and required-field progress while creating a teacher', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.teacherNew);

    expect(screen.getByRole('heading', { name: 'Live preview' })).toBeInTheDocument();
    const progress = screen.getByRole('progressbar', { name: 'Required fields completed' });
    expect(progress).toHaveAttribute('aria-valuemax', '3');
    expect(progress).toHaveAttribute('aria-valuenow', '0');

    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Alex Teacher');
    expect(
      within(screen.getByRole('complementary', { name: 'Live preview' })).getByText('Alex Teacher'),
    ).toBeInTheDocument();
    expect(progress).toHaveAttribute('aria-valuenow', '1');

    await user.click(screen.getByRole('combobox', { name: /School/ }));
    await user.click(screen.getByRole('option', { name: 'Greenfield' }));
    expect(screen.getByText(/ID assigned after creation · Greenfield/)).toBeInTheDocument();
    expect(progress).toHaveAttribute('aria-valuenow', '2');

    await user.type(screen.getByLabelText(/Password/), 'Password1!');
    expect(progress).toHaveAttribute('aria-valuenow', '3');
  });

  it('treats a duplicate create as already created and explains password reset', async () => {
    const user = userEvent.setup();
    createMock.mockRejectedValueOnce(
      new ApiError(409, 'Duplicate request', { code: 'DUPLICATE_REQUEST' }),
    );
    renderPage(PATHS.admin.teacherNew);

    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Alex Teacher');
    await user.click(screen.getByRole('combobox', { name: /School/ }));
    await user.click(screen.getByRole('option', { name: 'Greenfield' }));
    await user.type(screen.getByLabelText(/Password/), 'Password1!');
    await user.click(screen.getByRole('button', { name: 'Create teacher' }));

    await waitFor(() => {
      expect(toastMessageMock).toHaveBeenCalledWith(
        expect.stringContaining(
          'If you did not see the temporary password, reset the teacher’s password',
        ),
      );
    });
    expect(await screen.findByRole('heading', { name: 'Teachers' })).toBeInTheDocument();
  });

  it.each([
    ['create', PATHS.admin.teacherNew],
    ['edit', PATHS.admin.teacherEdit(teacher.id)],
  ])('renders one responsive teacher directory on the %s page', async (mode, path) => {
    const user = userEvent.setup();
    renderPage(path);

    const directory = screen.getByRole('region', { name: 'Teacher Directory' });
    const form = screen.getByRole('textbox', { name: /Full name/ }).closest('form');
    expect(form?.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(form?.firstElementChild?.firstElementChild?.getAttribute('style')).toContain(
      'linear-gradient',
    );
    expect(screen.getAllByRole('region', { name: 'Teacher Directory' })).toHaveLength(1);
    expect(directory.parentElement).toHaveClass('xl:sticky', 'xl:overflow-y-auto');
    expect(directory.parentElement?.parentElement).toHaveClass(
      'xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]',
    );
    expect(screen.getByRole('heading', { name: 'Live preview' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Required fields completed' })).toHaveAttribute(
      'aria-valuemax',
      mode === 'edit' ? '1' : '3',
    );
    const search = within(directory).getByRole('searchbox', { name: 'Search teachers' });
    expect(search.parentElement).toHaveClass('w-full', 'max-w-none');
    expect(search.parentElement?.parentElement).toHaveClass('space-y-4');
    expect(
      within(directory).getByRole('group', { name: 'Filter by account status' }),
    ).toBeVisible();
    expect(within(directory).getAllByRole('searchbox', { name: 'Search teachers' })).toHaveLength(
      1,
    );
    const link = within(directory).getByRole('link', { name: /Alex Teacher/ });
    expect(link).toHaveAttribute('href', PATHS.admin.teacherEdit(teacher.id));
    if (mode === 'edit') {
      expect(link).toHaveAttribute('aria-current', 'true');
      expect(screen.getByDisplayValue('Science')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Rename SteamX ID' }));
      expect(screen.getByRole('dialog', { name: 'Rename SteamX ID' })).toBeVisible();
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    } else {
      expect(screen.getByLabelText(/Password/)).toBeInTheDocument();
    }

    await user.click(within(directory).getByRole('button', { name: 'Inactive' }));
    expect(useUsersMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, role: 'teacher', status: 'INACTIVE' }),
    );
  });
});
