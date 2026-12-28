import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import type { CreateTeacherPayload, User, UserListParams } from '../../users/model/types';

const {
  useUsersMock,
  useUserMock,
  refetchMock,
  createMock,
  updateMock,
  statusMock,
  deleteMock,
  toastMessageMock,
  renameMock,
  resetMock,
  sameNameMock,
  deliveriesMock,
} = vi.hoisted(() => ({
  updateMock: vi.fn(),
  statusMock: vi.fn(),
  deleteMock: vi.fn(),
  useUsersMock: vi.fn(),
  useUserMock: vi.fn(),
  refetchMock: vi.fn(),
  createMock: vi.fn<(payload: CreateTeacherPayload) => Promise<unknown>>(),
  toastMessageMock: vi.fn(),
  renameMock: vi.fn(),
  resetMock: vi.fn(),
  sameNameMock: vi.fn(),
  deliveriesMock: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), message: toastMessageMock },
}));
vi.mock('../../users/queries', () => ({
  useUsers: useUsersMock,
  useUser: useUserMock,
  useCreateTeacher: () => ({ mutateAsync: createMock, isPending: false }),
  useUpdateUser: () => ({ mutateAsync: updateMock, isPending: false }),
  useUpdateUserStatus: () => ({ mutateAsync: statusMock, isPending: false }),
  useDeleteUser: () => ({ mutateAsync: deleteMock }),
  useRenameSteamxId: () => ({ mutateAsync: renameMock, isPending: false }),
  useResetUserPassword: () => ({ mutateAsync: resetMock, reset: vi.fn(), isPending: false }),
  useSameNameUser: sameNameMock,
}));
vi.mock('../../deliveries/queries', () => ({ useDeliveries: deliveriesMock }));
vi.mock('../../schools/queries', () => ({
  useSchool: (id: string) => ({
    data: id ? { id, name: 'Greenfield', status: 'ACTIVE' } : undefined,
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
  schoolId: '11111111-1111-4111-8111-111111111111',
  createdAt: '2026-10-01T00:00:00.000Z',
  mustChangePassword: false,
  profile: { primaryAssignment: 'Science' },
};

function teacherRoutes(path: string) {
  return (
    <TestRouter initialEntries={[path]}>
      <Routes>
        <Route path={PATHS.admin.teachers} element={<TeachersPage />} />
        <Route path={PATHS.admin.teacherNew} element={<TeacherCreatePage />} />
        <Route path={PATHS.admin.teacherEdit(':id')} element={<TeacherEditPage />} />
      </Routes>
    </TestRouter>
  );
}

function renderPage(path: string) {
  return render(teacherRoutes(path));
}

beforeEach(() => {
  vi.clearAllMocks();
  useUsersMock.mockImplementation((params: UserListParams) => ({
    data: { items: [teacher], page: params.page, limit: params.limit, total: 15 },
    isPending: false,
    isError: false,
    refetch: refetchMock,
  }));
  deliveriesMock.mockReturnValue({
    data: {
      items: [
        {
          id: 'delivery-1',
          displayName: 'Robotics 7A',
          course: { id: 'c1', title: 'Robotics' },
          status: 'ACTIVE',
          subscriptionActive: true,
        },
      ],
      page: 1,
      limit: 5,
      total: 1,
    },
    isPending: false,
    error: null,
  });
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
    expect(screen.getByRole('link', { name: /Alex Teacher/ })).toHaveAttribute(
      'href',
      PATHS.admin.teacherEdit(teacher.id),
    );
    expect(screen.getAllByText(teacher.steamxId)).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Copy SteamX ID' })).toBeInTheDocument();
    expect(screen.queryByText('Delivery assignments')).not.toBeInTheDocument();
    expect(screen.queryByText('Primary assignment')).not.toBeInTheDocument();
    // One list and one count per status filter.
    expect(useUsersMock).toHaveBeenCalledTimes(4);
    expect(useUsersMock).toHaveBeenCalledWith(expect.objectContaining({ limit: 10 }));

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(useUsersMock).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    await user.click(screen.getByRole('button', { name: 'Inactive 15' }));
    expect(screen.getByRole('button', { name: 'Inactive 15' })).toHaveAttribute(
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
          schoolId: '11111111-1111-4111-8111-111111111111',
        }),
      );
    });
  });

  it('retains the list error and retry state', async () => {
    useUsersMock.mockReturnValue({ isPending: false, isError: true, refetch: refetchMock });
    const user = userEvent.setup();
    renderPage(PATHS.admin.teachers);

    expect(
      screen.getByText(
        'Something went wrong. Please try again, and contact support if it keeps happening.',
      ),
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

  it('shows a taken email on the email field', async () => {
    const user = userEvent.setup();
    createMock.mockRejectedValueOnce(new ApiError(409, 'x', { code: 'EMAIL_TAKEN' }));
    renderPage(PATHS.admin.teacherNew);

    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Alex Teacher');
    await user.type(screen.getByRole('textbox', { name: /Email/ }), 'alex@school.edu');
    await user.click(screen.getByRole('combobox', { name: /School/ }));
    await user.click(screen.getByRole('option', { name: 'Greenfield' }));
    await user.type(screen.getByLabelText(/Password/), 'Password1!');
    await user.click(screen.getByRole('button', { name: 'Create teacher' }));

    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: /Email/ })).toBeInvalid();
    });
  });

  it('saves an edit and stays on the page', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.teacherEdit(teacher.id));

    const name = screen.getByRole('textbox', { name: /Full name/ });
    await user.clear(name);
    await user.type(name, 'Alex Rao');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledOnce();
    });
    expect(statusMock).not.toHaveBeenCalled();
    expect(name).toBeInTheDocument();
    expect(name).toHaveValue('Alex Rao');
  });

  it('keeps edited fields and leaves status alone when newer data arrives', async () => {
    const user = userEvent.setup();
    const path = PATHS.admin.teacherEdit(teacher.id);
    const view = renderPage(path);
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), ' edited');

    // Another admin deactivated this teacher and changed the email.
    useUserMock.mockReturnValue({
      data: { ...teacher, status: 'INACTIVE', email: 'new@school.edu' },
      isPending: false,
      error: null,
      refetch: refetchMock,
    });
    view.rerender(teacherRoutes(path));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith({
        id: teacher.id,
        body: {
          name: 'Alex Teacher edited',
          email: 'new@school.edu',
          primaryAssignment: 'Science',
        },
      });
    });
    expect(statusMock).not.toHaveBeenCalled();
  });

  it('keeps typed text when a background refetch fails', async () => {
    const user = userEvent.setup();
    const path = PATHS.admin.teacherEdit(teacher.id);
    const view = renderPage(path);
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), ' edited');
    useUserMock.mockReturnValue({
      data: teacher,
      isPending: false,
      error: new Error('offline'),
      refetch: refetchMock,
    });
    view.rerender(teacherRoutes(path));
    expect(screen.getByRole('textbox', { name: /Full name/ })).toHaveValue('Alex Teacher edited');
  });

  it('asks before saving a deactivation', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.teacherEdit(teacher.id));

    await user.click(
      within(screen.getByRole('radiogroup', { name: 'Account status' })).getByRole('radio', {
        name: 'Inactive',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Deactivate Alex Teacher?' });
    expect(statusMock).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Save and deactivate' }));

    await waitFor(() => {
      expect(statusMock).toHaveBeenCalledWith({ id: teacher.id, status: 'INACTIVE' });
    });
  });

  it('deletes after confirmation and returns to the list, even with unsaved changes', async () => {
    const user = userEvent.setup();
    deleteMock.mockResolvedValue(null);
    renderPage(PATHS.admin.teacherEdit(teacher.id));

    await user.type(screen.getByRole('textbox', { name: /Full name/ }), ' edited');
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete “Alex Teacher”?' });
    expect(deleteMock).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('heading', { name: 'Teachers' })).toBeInTheDocument();
    expect(deleteMock).toHaveBeenCalledExactlyOnceWith(teacher.id);
  });

  it('explains why a teacher with history cannot be deleted', async () => {
    const user = userEvent.setup();
    deleteMock.mockRejectedValue(new ApiError(409, 'x', { code: 'USER_HAS_HISTORY' }));
    renderPage(PATHS.admin.teacherEdit(teacher.id));

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete “Alex Teacher”?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Deactivate them instead');
  });

  it('shows the deliveries the teacher is assigned to', () => {
    renderPage(PATHS.admin.teacherEdit(teacher.id));
    expect(deliveriesMock).toHaveBeenCalledWith(expect.objectContaining({ teacherId: teacher.id }));
    expect(screen.getByRole('link', { name: 'Robotics 7A' })).toHaveAttribute(
      'href',
      PATHS.admin.deliveryTeachers('delivery-1'),
    );
  });

  it('deactivates from the row menu only after a confirmation', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.teachers);
    await user.click(screen.getByRole('button', { name: 'Actions for Alex Teacher' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Deactivate' }));
    const dialog = screen.getByRole('dialog', { name: 'Deactivate Alex Teacher?' });
    expect(dialog).toHaveTextContent('They stay on their deliveries');
    expect(statusMock).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Deactivate' }));
    expect(statusMock).toHaveBeenCalledWith({ id: teacher.id, status: 'INACTIVE' });
  });

  it('shows the new password after a reset from the row menu', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.teachers);
    await user.click(screen.getByRole('button', { name: 'Actions for Alex Teacher' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Reset password' }));
    const dialog = screen.getByRole('dialog', { name: 'Reset password' });
    await user.type(within(dialog).getByLabelText(/New password/), 'Password1!');
    await user.click(within(dialog).getByRole('button', { name: 'Reset password' }));
    expect(await within(dialog).findByText('Password1!')).toBeInTheDocument();
  });

  it('marks users who still have a temporary password', () => {
    useUsersMock.mockReturnValue({
      data: { items: [{ ...teacher, mustChangePassword: true }], page: 1, limit: 10, total: 1 },
      isPending: false,
      isError: false,
      refetch: refetchMock,
    });
    renderPage(PATHS.admin.teachers);
    expect(screen.getByText('Temporary password')).toBeInTheDocument();
  });

  it('does not show the directory on the create page', () => {
    renderPage(PATHS.admin.teacherNew);
    expect(screen.queryByRole('region', { name: 'Teacher Directory' })).not.toBeInTheDocument();
  });

  it('renders one responsive teacher directory on the edit page', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.teacherEdit(teacher.id));

    const directory = screen.getByRole('region', { name: 'Teacher Directory' });
    const form = screen.getByRole('textbox', { name: /Full name/ }).closest('form');
    expect(form?.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(form?.firstElementChild).toHaveClass('bg-logo-spectrum');
    expect(screen.getAllByRole('region', { name: 'Teacher Directory' })).toHaveLength(1);
    expect(directory.parentElement).toHaveClass('xl:sticky', 'xl:overflow-y-auto');
    expect(directory.parentElement?.parentElement).toHaveClass(
      'xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]',
    );
    expect(screen.getByRole('heading', { name: 'Live preview' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Required fields completed' })).toHaveAttribute(
      'aria-valuemax',
      '1',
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
    expect(link).toHaveAttribute('aria-current', 'true');
    expect(screen.getByDisplayValue('Science')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Rename SteamX ID' }));
    expect(screen.getByRole('dialog', { name: 'Rename SteamX ID' })).toBeVisible();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));

    await user.click(within(directory).getByRole('button', { name: 'Inactive' }));
    expect(useUsersMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, role: 'teacher', status: 'INACTIVE' }),
    );
  });
});

it('starts a new teacher with the school from the link', () => {
  renderPage(`${PATHS.admin.teacherNew}?schoolId=11111111-1111-4111-8111-111111111111`);

  expect(screen.getByRole('combobox', { name: /^School/ })).toHaveValue('Greenfield');
  expect(
    within(screen.getByRole('complementary', { name: 'Live preview' })).getByText(/Greenfield/),
  ).toBeInTheDocument();
});
