import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useNavigate } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';

const mocks = vi.hoisted(() => ({
  useDelivery: vi.fn(),
  create: vi.fn(),
  enroll: vi.fn(),
  refreshPicker: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  classSearchSchool: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError, message: vi.fn() },
}));
vi.mock('@/features/deliveries/queries', () => ({
  useDelivery: mocks.useDelivery,
  useInvalidateEnrollableStudents: () => mocks.refreshPicker,
}));
vi.mock('@/features/admin/users/queries', () => ({
  useCreateStudent: () => ({ mutateAsync: mocks.create, isPending: false }),
  useUpdateUser: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateUserStatus: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useRenameSteamxId: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUsers: vi.fn(),
}));
vi.mock('@/features/admin/deliveries/queries', () => ({
  useEnrollDeliveryStudents: () => ({ mutateAsync: mocks.enroll, isPending: false }),
}));
vi.mock('@/features/admin/schools/queries', () => ({
  useSchoolSearch: () => ({ options: [], isPending: false, isError: false }),
}));
vi.mock('@/features/admin/class-sections/queries', () => ({
  useClassSectionSearch: (_search: string, schoolId: string) => {
    mocks.classSearchSchool(schoolId);
    return {
      options: schoolId ? [{ value: 'cs1', label: 'Grade 5 - A' }] : [],
      isPending: false,
      isError: false,
    };
  },
}));

import { TeacherStudentCreatePage } from './TeacherStudentCreatePage';

const delivery = {
  id: 'd1',
  schoolId: 's1',
  displayName: 'Science - Blue',
  status: 'ACTIVE',
  subscriptionActive: true,
};
const created = { id: 'u1', name: 'Sam Student', steamxId: 'SCH-SAM001' };

function mockDelivery(over: Record<string, unknown> = {}) {
  mocks.useDelivery.mockReturnValue({
    data: delivery,
    isPending: false,
    refetch: vi.fn(),
    ...over,
  });
}

function BrowserBack() {
  const navigate = useNavigate();
  return <button onClick={() => void navigate(-1)}>Browser back</button>;
}

function renderPage() {
  return render(
    <TestRouter
      initialEntries={[
        PATHS.teacher.deliveryStudents('d1'),
        PATHS.teacher.deliveryStudentNew('d1'),
      ]}
    >
      <BrowserBack />
      <Routes>
        <Route
          path={PATHS.teacher.deliveryStudentNew(':id')}
          element={<TeacherStudentCreatePage />}
        />
        <Route path={PATHS.teacher.deliveryStudents(':id')} element={<p>Roster page</p>} />
      </Routes>
    </TestRouter>,
  );
}

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Sam Student');
  await user.click(screen.getByRole('combobox', { name: /Class section/ }));
  await user.click(screen.getByRole('option', { name: 'Grade 5 - A' }));
  await user.click(screen.getByRole('button', { name: 'Generate' }));
  await user.click(screen.getByRole('button', { name: 'Create student' }));
}

beforeEach(() => {
  vi.clearAllMocks();
  mockDelivery();
  mocks.create.mockResolvedValue(created);
  mocks.enroll.mockResolvedValue({ enrolled: 1, reactivated: 0, alreadyEnrolled: 0 });
});

describe('TeacherStudentCreatePage', () => {
  it('shows loading and not-found states', () => {
    mockDelivery({ data: undefined, isPending: true });
    const { unmount } = renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Loading delivery details');
    unmount();
    mockDelivery({ data: undefined, error: new ApiError(404, 'x', { code: 'NOT_FOUND' }) });
    renderPage();
    expect(
      screen.getByText(
        "We couldn't find what you were looking for. It may have been removed, or you may not have access.",
      ),
    ).toBeInTheDocument();
  });

  it('hides admin-only parts: school field and the /users directory', () => {
    renderPage();
    expect(screen.queryByRole('combobox', { name: /^School/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create a class' })).not.toBeInTheDocument();
    expect(mocks.classSearchSchool).toHaveBeenCalledWith('s1');
  });

  it('validates required fields before calling the API', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Create student' }));
    expect(await screen.findByText('Enter the student’s name')).toBeInTheDocument();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('creates in the delivery school, enrolls by default, then returns to the roster', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByLabelText('Enroll in this delivery')).toBeChecked();
    await fillAndSubmit(user);

    const slip = await screen.findByRole('dialog', { name: 'Login details' });
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Sam Student', classSectionId: 'cs1', schoolId: 's1' }),
    );
    expect(mocks.enroll).toHaveBeenCalledWith({
      deliveryId: 'd1',
      body: { studentIds: ['u1'] },
    });
    expect(mocks.refreshPicker).toHaveBeenCalled();
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Student created and enrolled');
    await user.click(within(slip).getByRole('button', { name: 'Done' }));
    await user.click(within(slip).getByRole('button', { name: 'Close anyway' }));
    expect(await screen.findByText('Roster page')).toBeInTheDocument();
  });

  it('asks before browser Back loses a password that was not saved', async () => {
    const user = userEvent.setup();
    renderPage();
    await fillAndSubmit(user);
    const slip = await screen.findByRole('dialog', { name: 'Login details' });

    await user.click(screen.getByRole('button', { name: 'Browser back' }));
    const question = await screen.findByRole('dialog', {
      name: 'Leave without saving the password?',
    });
    await user.click(within(question).getByRole('button', { name: 'Stay' }));

    // The slip is still open after the question closes.
    expect(slip).toHaveAttribute('open');
    expect(within(slip).getByText('SCH-SAM001')).toBeInTheDocument();
    expect(screen.queryByText('Roster page')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Browser back' }));
    await user.click(await screen.findByRole('button', { name: 'Leave' }));
    expect(await screen.findByText('Roster page')).toBeInTheDocument();
  });

  it('adds another student in the same class without leaving the page', async () => {
    const user = userEvent.setup();
    renderPage();
    await fillAndSubmit(user);
    const slip = await screen.findByRole('dialog', { name: 'Login details' });
    expect(within(slip).queryByText(/Not in any course yet/)).not.toBeInTheDocument();
    await user.click(within(slip).getByRole('button', { name: 'Done, add another' }));
    await user.click(within(slip).getByRole('button', { name: 'Close anyway' }));

    expect(screen.queryByText('Roster page')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Full name/ })).toHaveValue('');
    expect(screen.getByRole('combobox', { name: /Class section/ })).toHaveValue('Grade 5 - A');
  });

  it('skips enrollment when unchecked but still refreshes the picker', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByLabelText('Enroll in this delivery'));
    await fillAndSubmit(user);
    await screen.findByRole('dialog', { name: 'Login details' });
    expect(mocks.enroll).not.toHaveBeenCalled();
    expect(mocks.refreshPicker).toHaveBeenCalled();
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Student created');
  });

  it('disables enrollment with a reason when the delivery is inactive', async () => {
    const user = userEvent.setup();
    mockDelivery({ data: { ...delivery, status: 'INACTIVE' } });
    renderPage();
    const box = screen.getByLabelText('Enroll in this delivery');
    expect(box).toBeDisabled();
    expect(box).not.toBeChecked();
    expect(screen.getByText(/delivery is inactive/)).toBeInTheDocument();
    expect(
      screen.getByText('You can create the account now, but not enroll the student yet.'),
    ).toBeInTheDocument();
    await fillAndSubmit(user);
    await screen.findByRole('dialog', { name: 'Login details' });
    expect(mocks.enroll).not.toHaveBeenCalled();
  });

  it('keeps the account and offers to enroll again when enrollment fails', async () => {
    const user = userEvent.setup();
    mocks.enroll.mockRejectedValue(new ApiError(409, 'x', { code: 'DELIVERY_NOT_ACTIVE' }));
    renderPage();
    await fillAndSubmit(user);
    const slip = await screen.findByRole('dialog', { name: 'Login details' });
    const notice = 'Account created, but not enrolled in this delivery.';
    expect(within(slip).getByText(notice)).toBeInTheDocument();
    expect(within(slip).getByText(/delivery is inactive/)).toBeInTheDocument();
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Student created');

    // A second failure keeps the notice; success removes it. The account is never created again.
    await user.click(within(slip).getByRole('button', { name: 'Try again' }));
    expect(within(slip).getByText(notice)).toBeInTheDocument();
    mocks.enroll.mockResolvedValue({ enrolled: 1, reactivated: 0, alreadyEnrolled: 0 });
    await user.click(within(slip).getByRole('button', { name: 'Try again' }));
    expect(within(slip).queryByText(notice)).not.toBeInTheDocument();
    expect(mocks.toastSuccess).toHaveBeenLastCalledWith('Student enrolled');
    expect(mocks.enroll).toHaveBeenLastCalledWith({
      deliveryId: 'd1',
      body: { studentIds: ['u1'] },
    });
    expect(mocks.create).toHaveBeenCalledOnce();
  });

  it('shows the API error and does not enroll when creation fails', async () => {
    const user = userEvent.setup();
    mocks.create.mockRejectedValue(new ApiError(404, 'x', { code: 'NOT_FOUND' }));
    renderPage();
    await fillAndSubmit(user);
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
    expect(mocks.enroll).not.toHaveBeenCalled();
    expect(mocks.refreshPicker).not.toHaveBeenCalled();
  });
});
