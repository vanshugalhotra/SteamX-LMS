import { useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import type { CreateStudentPayload, User, UserListParams } from '../../users/model/types';

const {
  useUsersMock,
  useUserMock,
  useClassSectionMock,
  refetchMock,
  createMock,
  updateMock,
  statusMock,
  deleteMock,
  toastMessageMock,
  renameMock,
  resetMock,
  sameNameMock,
  createClassMock,
} = vi.hoisted(() => ({
  useUsersMock: vi.fn(),
  useUserMock: vi.fn(),
  useClassSectionMock: vi.fn(),
  refetchMock: vi.fn(),
  createMock: vi.fn<(payload: CreateStudentPayload) => Promise<unknown>>(),
  updateMock: vi.fn(),
  statusMock: vi.fn(),
  deleteMock: vi.fn(),
  toastMessageMock: vi.fn(),
  renameMock: vi.fn(),
  resetMock: vi.fn(),
  sameNameMock: vi.fn(),
  createClassMock: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), message: toastMessageMock },
}));
vi.mock('../../users/queries', () => ({
  useUsers: useUsersMock,
  useUser: useUserMock,
  useCreateStudent: () => ({ mutateAsync: createMock, isPending: false }),
  useUpdateUser: () => ({ mutateAsync: updateMock, isPending: false }),
  useUpdateUserStatus: () => ({ mutateAsync: statusMock, isPending: false }),
  useDeleteUser: () => ({ mutateAsync: deleteMock }),
  useRenameSteamxId: () => ({ mutateAsync: renameMock, isPending: false }),
  useResetUserPassword: () => ({ mutateAsync: resetMock, reset: vi.fn(), isPending: false }),
  useSameNameUser: sameNameMock,
}));
vi.mock('../../schools/queries', () => ({
  useSchoolNames: () =>
    new Map([
      ['11111111-1111-4111-8111-111111111111', 'Greenfield'],
      ['school-2', 'Oak School'],
    ]),
  useSchoolSearch: () => ({
    options: [
      { value: '11111111-1111-4111-8111-111111111111', label: 'Greenfield' },
      { value: 'school-2', label: 'Oak School' },
    ],
    isPending: false,
    isError: false,
  }),
  useAnySchoolSearch: () => ({
    options: [{ value: '11111111-1111-4111-8111-111111111111', label: 'Greenfield' }],
    isPending: false,
    isError: false,
  }),
}));
vi.mock('@/features/class-sections/queries', () => ({
  useClassSection: useClassSectionMock,
  useCreateClassSection: () => ({ mutateAsync: createClassMock }),
  useClassSectionSearch: (_search: string, schoolId: string) => ({
    options: schoolId ? [{ value: `class-${schoolId}`, label: 'Grade 5 - A' }] : [],
    isPending: false,
    isError: false,
  }),
}));

import { StudentCreatePage } from './StudentCreatePage';
import { StudentEditPage } from './StudentEditPage';
import { StudentsPage } from './StudentsPage';

const student: User = {
  id: 'student-1',
  steamxId: 'GPS-ALEX123',
  name: 'Alex Student',
  email: null,
  status: 'ACTIVE',
  role: { key: 'student', name: 'Student' },
  userType: 'STUDENT',
  schoolId: '11111111-1111-4111-8111-111111111111',
  createdAt: '2026-10-01T00:00:00.000Z',
  mustChangePassword: false,
  profile: {
    guardianName: 'Sam Student',
    classSectionId: 'class-11111111-1111-4111-8111-111111111111',
  },
};

function studentRoutes(path: string) {
  return (
    <TestRouter initialEntries={[path]}>
      <Routes>
        <Route path={PATHS.admin.students} element={<StudentsPage />} />
        <Route path={PATHS.admin.studentNew} element={<StudentCreatePage />} />
        <Route path={PATHS.admin.studentEdit(':id')} element={<StudentEditPage />} />
      </Routes>
    </TestRouter>
  );
}

function renderPage(path: string) {
  return render(studentRoutes(path));
}

describe('student tab titles', () => {
  it.each([
    [PATHS.admin.students, 'Students · STEAMX LMS'],
    [PATHS.admin.studentNew, 'Add student · Students · STEAMX LMS'],
    [PATHS.admin.studentEdit('student-1'), 'Edit Alex Student · Students · STEAMX LMS'],
  ])('names %s', (path, title) => {
    renderPage(path);

    expect(document.title).toBe(title);
  });
});

beforeEach(() => {
  vi.clearAllMocks();
  useUsersMock.mockImplementation((params: UserListParams) => ({
    data: { items: [student], page: params.page, limit: params.limit, total: 15 },
    isPending: false,
    isError: false,
    refetch: refetchMock,
  }));
  useUserMock.mockReturnValue({
    data: student,
    isPending: false,
    error: null,
    refetch: refetchMock,
  });
  useClassSectionMock.mockReturnValue({
    data: { className: 'Grade 5', sectionName: 'A' },
    isPending: false,
  });
});

describe('Students pages', () => {
  it('shows the login slip once after create, then returns to the list', async () => {
    const user = userEvent.setup();
    createMock.mockResolvedValueOnce(student);
    renderPage(PATHS.admin.studentNew);

    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Alex Student');
    await user.click(screen.getByRole('combobox', { name: /School/ }));
    await user.click(screen.getByRole('option', { name: 'Greenfield' }));
    await user.click(screen.getByRole('combobox', { name: /Class section/ }));
    await user.click(screen.getByRole('option', { name: 'Grade 5 - A' }));
    await user.click(screen.getByRole('button', { name: 'Generate' }));
    const generated = screen.getByLabelText<HTMLInputElement>(/Password/).value;
    expect(generated).toHaveLength(12);
    expect(screen.queryAllByText('(not met)', { exact: false })).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Create student' }));

    const slip = await screen.findByRole('dialog', { name: 'Login details' });
    expect(within(slip).getByText(student.steamxId)).toBeInTheDocument();
    expect(within(slip).getByText(generated)).toBeInTheDocument();
    expect(within(slip).getByRole('button', { name: 'Print slip' })).toBeInTheDocument();
    expect(within(slip).getByRole('button', { name: 'Download slip' })).toBeInTheDocument();
    expect(within(slip).getByText(/Not in any course yet/)).toBeInTheDocument();
    await user.click(within(slip).getByRole('button', { name: 'Done' }));
    // Nothing was copied, printed or downloaded, so closing asks first.
    expect(within(slip).getByText(/Close without saving the password/)).toBeInTheDocument();
    await user.click(within(slip).getByRole('button', { name: 'Keep open' }));
    expect(within(slip).getByText(generated)).toBeInTheDocument();
    await user.click(within(slip).getByRole('button', { name: 'Copy' }));
    await waitFor(async () => {
      expect(await navigator.clipboard.readText()).toContain(generated);
    });
    await user.click(within(slip).getByRole('button', { name: 'Done' }));

    expect(await screen.findByRole('heading', { name: 'Students' })).toBeInTheDocument();
    expect(screen.queryByText(generated)).not.toBeInTheDocument();
  });

  it('treats a duplicate create as already created and explains password reset', async () => {
    const user = userEvent.setup();
    createMock.mockRejectedValueOnce(
      new ApiError(409, 'Duplicate request', { code: 'DUPLICATE_REQUEST' }),
    );
    renderPage(PATHS.admin.studentNew);

    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Alex Student');
    await user.click(screen.getByRole('combobox', { name: /School/ }));
    await user.click(screen.getByRole('option', { name: 'Greenfield' }));
    await user.click(screen.getByRole('combobox', { name: /Class section/ }));
    await user.click(screen.getByRole('option', { name: 'Grade 5 - A' }));
    await user.type(screen.getByLabelText(/Password/), 'Password1!');
    await user.click(screen.getByRole('button', { name: 'Create student' }));

    await waitFor(() => {
      expect(toastMessageMock).toHaveBeenCalledWith(
        expect.stringContaining(
          'If you did not see the temporary password, reset the student’s password',
        ),
      );
    });
    expect(await screen.findByRole('heading', { name: 'Students' })).toBeInTheDocument();
  });

  it('deletes after confirmation and returns to the list, even with unsaved changes', async () => {
    const user = userEvent.setup();
    deleteMock.mockResolvedValue(null);
    renderPage(PATHS.admin.studentEdit(student.id));

    await user.type(screen.getByRole('textbox', { name: /Full name/ }), ' edited');
    await user.click(screen.getByRole('button', { name: 'Delete student' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete “Alex Student”?' });
    expect(deleteMock).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('heading', { name: 'Students' })).toBeInTheDocument();
    expect(deleteMock).toHaveBeenCalledExactlyOnceWith(student.id);
  });

  it('creates a class in a dialog and keeps what was already typed', async () => {
    const user = userEvent.setup();
    createClassMock.mockResolvedValue({
      id: 'class-new',
      className: 'Grade 9',
      sectionName: 'All',
    });
    renderPage(PATHS.admin.studentNew);
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Alex Student');
    await user.click(screen.getByRole('combobox', { name: /School/ }));
    await user.click(screen.getByRole('option', { name: 'Greenfield' }));
    await user.click(screen.getByRole('button', { name: 'Create a class' }));
    const dialog = screen.getByRole('dialog', { name: 'Create a class' });
    await user.type(within(dialog).getByRole('textbox', { name: /^Class/ }), 'Grade 9');
    await user.click(within(dialog).getByRole('button', { name: 'Create class' }));

    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: /Class section/ })).toHaveValue('Grade 9 - All');
    });
    expect(createClassMock).toHaveBeenCalledWith({
      schoolId: '11111111-1111-4111-8111-111111111111',
      className: 'Grade 9',
    });
    expect(screen.getByRole('textbox', { name: /Full name/ })).toHaveValue('Alex Student');
    expect(createMock).not.toHaveBeenCalled();
  });

  it('renames with a fixed school prefix and shows the new ID on the same page', async () => {
    const user = userEvent.setup();
    // Like the real query: the page renders again once the renamed user is refetched.
    let refetchUser: (user: User) => void = vi.fn();
    useUserMock.mockImplementation(() => {
      const [data, setData] = useState(student);
      refetchUser = setData;
      return { data, isPending: false, error: null };
    });
    renameMock.mockImplementation(() => {
      refetchUser({ ...student, steamxId: 'GPS-ADAL042' });
      return Promise.resolve();
    });
    renderPage(PATHS.admin.studentEdit(student.id));
    await user.click(screen.getByRole('button', { name: 'Rename STEAMX ID' }));
    const dialog = screen.getByRole('dialog', { name: 'Rename STEAMX ID' });
    expect(within(dialog).getByText('GPS-')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox'), 'adal042{Enter}');

    await waitFor(() => {
      expect(renameMock).toHaveBeenCalledWith({ id: student.id, steamxId: 'GPS-ADAL042' });
    });
    expect(updateMock).not.toHaveBeenCalled();
    const details = screen.getByRole('group', { name: 'Sign-in details' });
    expect(await within(details).findByText('GPS-ADAL042')).toBeInTheDocument();
  });

  it('keeps edited fields and leaves status alone when newer data arrives', async () => {
    const user = userEvent.setup();
    const view = renderPage(PATHS.admin.studentEdit(student.id));
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), ' edited');

    // Another admin deactivated the student and changed the guardian.
    useUserMock.mockReturnValue({
      data: {
        ...student,
        status: 'INACTIVE',
        profile: { ...student.profile, guardianName: 'New Guardian' },
      },
      isPending: false,
      error: null,
      refetch: refetchMock,
    });
    view.rerender(studentRoutes(PATHS.admin.studentEdit(student.id)));

    expect(screen.getByRole('textbox', { name: /Full name/ })).toHaveValue('Alex Student edited');
    expect(screen.getByRole('textbox', { name: /Guardian name/ })).toHaveValue('New Guardian');
    // The edit is still unsaved, so leaving asks first.
    await user.click(screen.getAllByRole('link', { name: 'Students' })[0]);
    await user.click(screen.getByRole('button', { name: 'Keep editing' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith({
        id: student.id,
        body: {
          name: 'Alex Student edited',
          guardianName: 'New Guardian',
          classSectionId: student.profile?.classSectionId,
        },
      });
    });
    expect(statusMock).not.toHaveBeenCalled();

    // Saved, so leaving does not ask about unsaved changes.
    await user.click(screen.getAllByRole('link', { name: 'Students' })[0]);
    expect(await screen.findByRole('heading', { name: 'Students' })).toBeInTheDocument();
  });
});
