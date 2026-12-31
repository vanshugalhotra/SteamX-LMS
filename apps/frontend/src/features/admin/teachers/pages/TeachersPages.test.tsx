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
vi.mock('@/features/deliveries/queries', () => ({ useDeliveries: deliveriesMock }));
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
          course: { id: 'c1', title: 'Robotics', thumbnail: { key: 'robot' } },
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

  it('keeps the new status unsaved when the details save but the status is refused', async () => {
    const user = userEvent.setup();
    useUserMock.mockReturnValue({
      data: { ...teacher, status: 'INACTIVE' },
      isPending: false,
      error: null,
      refetch: refetchMock,
    });
    updateMock.mockResolvedValue(teacher);
    statusMock.mockRejectedValueOnce(
      new ApiError(409, 'School inactive', { code: 'SCHOOL_INACTIVE' }),
    );
    renderPage(PATHS.admin.teacherEdit(teacher.id));
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), ' edited');
    await user.click(screen.getByRole('radio', { name: 'Active' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText(/Details saved, but the status was not changed/),
    ).toBeInTheDocument();
    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('textbox', { name: /Full name/ })).toHaveValue('Alex Teacher edited');
    expect(screen.getByRole('radio', { name: 'Active' })).toBeChecked();

    // The status is still an unsaved change, so saving again sends it again.
    statusMock.mockResolvedValueOnce(teacher);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(statusMock).toHaveBeenCalledTimes(2);
    });
    expect(statusMock).toHaveBeenLastCalledWith({ id: teacher.id, status: 'ACTIVE' });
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
});
