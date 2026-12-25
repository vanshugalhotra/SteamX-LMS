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
vi.mock('../../class-sections/queries', () => ({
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
  it('keeps the table and server-backed search, filters, pagination, and actions', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.students);
    expect(screen.getByRole('heading', { name: 'Students' }).closest('section')).toHaveClass(
      'min-h-52',
    );
    expect(screen.getByRole('link', { name: 'Add student' })).toHaveAttribute(
      'href',
      PATHS.admin.studentNew,
    );
    expect(screen.getByRole('link', { name: /Alex Student/ })).toHaveAttribute(
      'href',
      PATHS.admin.studentEdit(student.id),
    );
    expect(screen.getAllByText(student.steamxId)).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Copy SteamX ID' })).toBeInTheDocument();
    expect(screen.queryByText('Class')).not.toBeInTheDocument();
    // One list and one count per status filter.
    expect(useUsersMock).toHaveBeenCalledTimes(4);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(useUsersMock).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    await user.click(screen.getByRole('button', { name: 'Inactive 15' }));
    expect(screen.getByRole('button', { name: 'Inactive 15' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('combobox', { name: 'Filter by school' }));
    await user.click(screen.getByRole('option', { name: 'Greenfield' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search students' }), 'Alex');
    await waitFor(() => {
      expect(useUsersMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 1,
          limit: 10,
          q: 'Alex',
          role: 'student',
          status: 'INACTIVE',
          schoolId: '11111111-1111-4111-8111-111111111111',
        }),
      );
    });
  });

  it('retains list loading, error, retry and empty states', async () => {
    const user = userEvent.setup();
    useUsersMock.mockReturnValue({ isPending: true, isError: false, refetch: refetchMock });
    const { rerender } = renderPage(PATHS.admin.students);
    expect(screen.getByLabelText('Loading students')).toBeInTheDocument();
    useUsersMock.mockReturnValue({ isPending: false, isError: true, refetch: refetchMock });
    rerender(
      <TestRouter>
        <StudentsPage />
      </TestRouter>,
    );
    expect(
      screen.getByText(
        'Something went wrong. Please try again, and contact support if it keeps happening.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refetchMock).toHaveBeenCalledOnce();
    useUsersMock.mockReturnValue({
      data: { items: [], total: 0 },
      isPending: false,
      isError: false,
      refetch: refetchMock,
    });
    rerender(
      <TestRouter>
        <StudentsPage />
      </TestRouter>,
    );
    expect(screen.getByText('No students yet')).toBeInTheDocument();
  });

  it('updates preview and required progress without revealing the password or stale class', async () => {
    const user = userEvent.setup();
    createMock.mockRejectedValueOnce(new Error('Connection lost'));
    renderPage(PATHS.admin.studentNew);
    const preview = screen.getByRole('complementary', { name: 'Live preview' });
    const progress = within(preview).getByRole('progressbar', {
      name: 'Required fields completed',
    });
    expect(progress).toHaveAttribute('aria-valuemax', '4');
    expect(progress).toHaveAttribute('aria-valuenow', '0');
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Alex Student');
    await user.type(screen.getByRole('textbox', { name: /Guardian name/ }), 'Sam');
    await user.click(screen.getByRole('combobox', { name: /School/ }));
    await user.click(screen.getByRole('option', { name: 'Greenfield' }));
    await user.click(screen.getByRole('combobox', { name: /Class section/ }));
    await user.click(screen.getByRole('option', { name: 'Grade 5 - A' }));
    await user.type(screen.getByLabelText(/Password/), 'Password1!');
    expect(within(preview).getByText('Alex Student')).toBeInTheDocument();
    expect(within(preview).getByText(/Greenfield/)).toBeInTheDocument();
    expect(within(preview).getByText(/Grade 5 - A · Guardian: Sam/)).toBeInTheDocument();
    expect(within(preview).queryByText(/Password1!/)).not.toBeInTheDocument();
    expect(progress).toHaveAttribute('aria-valuenow', '4');
    await user.click(screen.getByRole('combobox', { name: /School/ }));
    await user.click(screen.getByRole('option', { name: 'Oak School' }));
    expect(within(preview).getByText(/Oak School/)).toBeInTheDocument();
    expect(within(preview).queryByText(/Grade 5 - A/)).not.toBeInTheDocument();
    expect(progress).toHaveAttribute('aria-valuenow', '3');
    await user.click(screen.getByRole('combobox', { name: /Class section/ }));
    await user.click(screen.getByRole('option', { name: 'Grade 5 - A' }));
    await user.click(screen.getByRole('button', { name: 'Create student' }));
    await waitFor(() => {
      expect(createMock).toHaveBeenCalledWith({
        id: createMock.mock.calls[0][0].id,
        name: 'Alex Student',
        guardianName: 'Sam',
        schoolId: 'school-2',
        classSectionId: 'class-school-2',
        password: 'Password1!',
      });
    });

    const firstId = createMock.mock.calls[0][0].id;
    expect(firstId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    await user.click(screen.getByRole('button', { name: 'Create student' }));
    await waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(2);
    });
    expect(createMock.mock.calls[1][0].id).toBe(firstId);
  });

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
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete “Alex Student”?' });
    expect(deleteMock).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('heading', { name: 'Students' })).toBeInTheDocument();
    expect(deleteMock).toHaveBeenCalledExactlyOnceWith(student.id);
  });

  it('explains why a student with history cannot be deleted', async () => {
    const user = userEvent.setup();
    deleteMock.mockRejectedValue(new ApiError(409, 'x', { code: 'USER_HAS_HISTORY' }));
    renderPage(PATHS.admin.studentEdit(student.id));

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete “Alex Student”?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Deactivate them instead');
  });

  it('filters by class only inside a chosen school', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.students);
    expect(screen.getByRole('combobox', { name: 'Filter by class' })).toBeDisabled();
    await user.click(screen.getByRole('combobox', { name: 'Filter by school' }));
    await user.click(screen.getByRole('option', { name: 'Greenfield' }));
    expect(screen.getByRole('combobox', { name: 'Filter by class' })).toBeEnabled();
  });

  it('sends the class filter from the link, and drops it when the school changes', async () => {
    const user = userEvent.setup();
    const classId = '22222222-2222-4222-8222-222222222222';
    renderPage(
      `${PATHS.admin.students}?schoolId=11111111-1111-4111-8111-111111111111&classSectionId=${classId}`,
    );
    expect(useUsersMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ classSectionId: classId }),
    );
    await user.click(screen.getAllByRole('button', { name: 'Clear Filter by school' })[0]);
    expect(useUsersMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ schoolId: undefined, classSectionId: undefined }),
    );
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

  it('warns about the same name in the school without blocking', async () => {
    const user = userEvent.setup();
    sameNameMock.mockImplementation((_role: string, schoolId: string, name: string) =>
      schoolId && name === 'Alex Student' ? student : undefined,
    );
    renderPage(PATHS.admin.studentNew);
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Alex Student');
    await user.click(screen.getByRole('combobox', { name: /School/ }));
    expect(screen.queryByText(/is already in this school/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: 'Greenfield' }));
    expect(screen.getByText(/GPS-ALEX123\) is already in this school/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create student' })).toBeEnabled();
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
    await user.click(screen.getByRole('button', { name: 'Rename SteamX ID' }));
    const dialog = screen.getByRole('dialog', { name: 'Rename SteamX ID' });
    expect(within(dialog).getByText('GPS-')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox'), 'adal042{Enter}');

    await waitFor(() => {
      expect(renameMock).toHaveBeenCalledWith({ id: student.id, steamxId: 'GPS-ADAL042' });
    });
    expect(updateMock).not.toHaveBeenCalled();
    expect(await screen.findByDisplayValue('GPS-ADAL042')).toBeInTheDocument();
  });

  it('says that a class change does not move deliveries', async () => {
    const user = userEvent.setup();
    useUserMock.mockReturnValue({
      data: { ...student, profile: { classSectionId: 'class-old' } },
      isPending: false,
      error: null,
    });
    renderPage(PATHS.admin.studentEdit(student.id));
    expect(screen.queryByText(/does not change the student’s deliveries/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: /Class section/ }));
    await user.click(screen.getByRole('option', { name: 'Grade 5 - A' }));
    expect(screen.getByText(/does not change the student’s deliveries/)).toBeInTheDocument();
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

  it('changes status when the admin changed it', async () => {
    const user = userEvent.setup();
    const view = renderPage(PATHS.admin.studentEdit(student.id));
    await user.click(screen.getByRole('radio', { name: 'Inactive' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await user.click(screen.getByRole('button', { name: 'Save and deactivate' }));
    await waitFor(() => {
      expect(statusMock).toHaveBeenCalledWith({ id: student.id, status: 'INACTIVE' });
    });

    // Once saved, the status is no longer an edit: a later change elsewhere shows up.
    useUserMock.mockReturnValue({ data: { ...student }, isPending: false, error: null });
    view.rerender(studentRoutes(PATHS.admin.studentEdit(student.id)));
    expect(screen.getByRole('radio', { name: 'Active' })).toBeChecked();
  });

  it('does not show the directory on the create page', () => {
    renderPage(PATHS.admin.studentNew);
    expect(screen.queryByRole('region', { name: 'Student Directory' })).not.toBeInTheDocument();
  });

  it('renders one responsive directory on the edit page', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.studentEdit(student.id));
    const directory = screen.getByRole('region', { name: 'Student Directory' });
    const form = screen.getByRole('textbox', { name: /Full name/ }).closest('form');
    expect(form?.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(form?.firstElementChild).toHaveClass('bg-logo-spectrum');
    expect(screen.getAllByRole('region', { name: 'Student Directory' })).toHaveLength(1);
    expect(directory.parentElement).toHaveClass('xl:sticky', 'xl:overflow-y-auto');
    expect(directory.parentElement?.parentElement).toHaveClass(
      'xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]',
    );
    expect(
      within(directory).getByRole('searchbox', { name: 'Search students' }).parentElement,
    ).toHaveClass('w-full', 'max-w-none');
    expect(
      within(directory).getByRole('group', { name: 'Filter by account status' }),
    ).toBeVisible();
    const link = within(directory).getByRole('link', { name: /Alex Student/ });
    expect(link).toHaveAttribute('href', PATHS.admin.studentEdit(student.id));
    expect(link).toHaveAttribute('aria-current', 'true');
    const preview = screen.getByRole('complementary', { name: 'Live preview' });
    expect(within(preview).getByText(/Grade 5 - A · Guardian: Sam Student/)).toBeInTheDocument();
    expect(within(preview).getByText('Active')).toBeInTheDocument();
    expect(within(preview).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2');
    await user.click(
      within(screen.getByRole('radiogroup', { name: 'Account status' })).getByRole('radio', {
        name: 'Inactive',
      }),
    );
    expect(within(preview).getByText('Inactive')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Rename SteamX ID' }));
    expect(screen.getByRole('dialog', { name: 'Rename SteamX ID' })).toBeVisible();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await user.click(within(directory).getByRole('button', { name: 'Inactive' }));
    expect(useUsersMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, role: 'student', status: 'INACTIVE' }),
    );
  });

  it.each(['loading', 'not found', 'error'])(
    'keeps directory in the edit grid during %s',
    async (state) => {
      if (state === 'loading') {
        useUserMock.mockReturnValue({ isPending: true, error: null, refetch: refetchMock });
      } else {
        useUserMock.mockReturnValue({
          isPending: false,
          error: new ApiError(state === 'not found' ? 404 : 500, 'Error'),
          refetch: refetchMock,
        });
      }
      renderPage(PATHS.admin.studentEdit('missing'));
      const directory = screen.getByRole('region', { name: 'Student Directory' });
      expect(directory.parentElement).toHaveClass('xl:sticky', 'xl:overflow-y-auto');
      if (state === 'loading')
        expect(screen.getByLabelText('Loading student')).toHaveClass('motion-safe:animate-pulse');
      if (state === 'not found') expect(screen.getByText('Student not found')).toBeInTheDocument();
      if (state === 'error') {
        await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
        expect(refetchMock).toHaveBeenCalledOnce();
      }
    },
  );
});
