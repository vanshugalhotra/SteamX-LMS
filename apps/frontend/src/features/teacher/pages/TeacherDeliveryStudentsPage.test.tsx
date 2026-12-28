import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Link, Route, Routes, useLocation } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { ApiError } from '@/lib/api-client';
import type { Delivery, DeliveryEnrollment } from '@/features/admin/deliveries/model/types';
import type { StudentProgress } from '@/features/deliveries/model/types';

const mocks = vi.hoisted(() => ({
  useDelivery: vi.fn(),
  useDeliveryEnrollments: vi.fn(),
  useStudentProgressList: vi.fn(),
  enroll: vi.fn(),
  invalidateProgress: vi.fn(),
  remove: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { success: mocks.toastSuccess } }));
vi.mock('@/features/deliveries/queries', () => ({
  useDelivery: mocks.useDelivery,
  useStudentProgressList: mocks.useStudentProgressList,
  useInvalidateStudentProgress: () => mocks.invalidateProgress,
  useEnrollableStudentSearch: () => ({
    options: [
      { value: 'st8', label: 'Pia Park' },
      { value: 'st9', label: 'Quinn Reyes' },
    ],
    isPending: false,
    isError: false,
  }),
}));
vi.mock('@/features/admin/deliveries/queries', () => ({
  useDeliveryEnrollments: mocks.useDeliveryEnrollments,
  useEnrollDeliveryStudents: () => ({ mutateAsync: mocks.enroll, isPending: false }),
  useRemoveDeliveryStudent: () => ({ mutateAsync: mocks.remove, isPending: false }),
}));
vi.mock('@/features/admin/deliveries/components/AddClassDialog', () => ({
  AddClassDialog: ({ delivery }: { delivery: { id: string } }) => (
    <div role="dialog" aria-label="Add class stub">
      class:{delivery.id}
    </div>
  ),
}));
// The admin reset dialog has its own tests; a stub exposes the props this page passes it.
vi.mock('@/features/admin/users/components/ResetCredentialDialog', () => ({
  ResetCredentialDialog: (props: {
    user: { id: string; name: string; steamxId: string };
    onClose: () => void;
    onSuccess?: () => void;
  }) => (
    <div role="dialog" aria-label="Reset stub">
      reset:{props.user.id}:{props.user.name}:{props.user.steamxId}
      <button type="button" onClick={props.onClose}>
        close
      </button>
      <button type="button" onClick={props.onSuccess}>
        reset done
      </button>
    </div>
  ),
}));

import { TeacherDeliveryStudentsPage } from './TeacherDeliveryStudentsPage';

const delivery: Delivery = {
  id: 'd1',
  schoolId: 's1',
  course: { id: 'c1', title: 'Science' },
  label: 'Blue',
  academicYear: '2026-27',
  status: 'ACTIVE',
  displayName: 'Science - Blue - 2026-27',
  subscriptionActive: true,
  activeTeachers: [{ id: 'teacher-1', name: 'Ava Rivers' }],
  activeStudentCount: 24,
  createdAt: '',
  updatedAt: '',
};

function row(status: DeliveryEnrollment['status'], id = 'st1', name = 'Sam Student') {
  return {
    id: `e-${id}`,
    studentId: id,
    name,
    steamxId: 'SCH-SAM001',
    classSection: { id: 'cs', className: 'Grade 8', sectionName: 'A' },
    status,
    enrolledAt: '',
    enrolledBy: null,
    endedAt: null,
    endedBy: null,
  } satisfies DeliveryEnrollment;
}

function mockDelivery(over: Record<string, unknown> = {}) {
  mocks.useDelivery.mockReturnValue({
    data: delivery,
    isPending: false,
    refetch: vi.fn(),
    ...over,
  });
}

function student(over: Partial<StudentProgress> = {}): StudentProgress {
  return {
    id: 'st1',
    name: 'Sam Student',
    steamxId: 'SCH-SAM001',
    classSection: { className: 'Grade 8', sectionName: 'A' },
    lessonsCompleted: 2,
    lessonsTotal: 3,
    assignments: { notSubmitted: 1, submitted: 0, graded: 1 },
    averageGradePercent: 85,
    averageGradeLevel: '4-',
    mustChangePassword: false,
    ...over,
  };
}

/** The Active tab. The other tabs use mockRoster. */
function mockProgress(items: StudentProgress[] | undefined, over: Record<string, unknown> = {}) {
  mocks.useStudentProgressList.mockReturnValue({
    data: items && { page: 1, limit: 20, total: items.length, items },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
    ...over,
  });
}

function mockRoster(items: DeliveryEnrollment[] | undefined, over: Record<string, unknown> = {}) {
  mocks.useDeliveryEnrollments.mockReturnValue({
    data: items && { page: 1, limit: 20, total: items.length, items },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
    ...over,
  });
}

function StudentStub() {
  return <p>Back to {(useLocation().state as { from?: string } | null)?.from}</p>;
}

function renderPage(search = '') {
  return render(
    <TestRouter initialEntries={[`/steamx/teacher/deliveries/d1/students${search}`]}>
      <Link to="/elsewhere">Leave page</Link>
      <Routes>
        <Route
          path="/steamx/teacher/deliveries/:id/students"
          element={<TeacherDeliveryStudentsPage />}
        />
        <Route
          path="/steamx/teacher/deliveries/:id/students/:studentId"
          element={<StudentStub />}
        />
      </Routes>
    </TestRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockDelivery();
  mockProgress([student()]);
  mockRoster([row('ACTIVE'), row('REMOVED', 'st2', 'Rae Removed')]);
});

describe('TeacherDeliveryStudentsPage', () => {
  it('shows loading and not-found states for the delivery', () => {
    mockDelivery({ data: undefined, isPending: true });
    const { unmount } = renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Loading delivery details');
    unmount();

    mockDelivery({
      data: undefined,
      isPending: false,
      error: new ApiError(404, 'x', { code: 'NOT_FOUND' }),
    });
    renderPage();
    expect(screen.getByText('Delivery not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('shows a retryable error when the roster fails to load', async () => {
    const refetch = vi.fn();
    mockProgress(undefined, { isError: true, refetch });
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(refetch).toHaveBeenCalled();
  });

  it('opens a student with the way back to the same search', async () => {
    renderPage('?q=sam');
    await userEvent.click(screen.getByRole('link', { name: 'Sam Student' }));
    expect(
      screen.getByText('Back to /steamx/teacher/deliveries/d1/students?q=sam'),
    ).toBeInTheDocument();
  });

  it('shows the empty state', () => {
    mockProgress([]);
    renderPage();
    expect(screen.getByText('No students yet')).toBeInTheDocument();
  });

  it('shows how each active student is doing and links to their page', () => {
    mockProgress([
      student(),
      student({
        id: 'st3',
        name: 'New Kid',
        lessonsCompleted: 0,
        lessonsTotal: 0,
        assignments: { notSubmitted: 0, submitted: 0, graded: 0 },
        averageGradePercent: null,
        averageGradeLevel: null,
      }),
    ]);
    renderPage();
    const [sam, kid] = screen
      .getAllByRole('button', { name: /^Remove / })
      .map((button) => button.closest('li'));
    for (const text of ['2 of 3 lessons', '1 not submitted', '85%', '1 of 2 graded']) {
      expect(sam).toHaveTextContent(text);
    }
    for (const text of ['None released', 'No assignments', 'No grades yet']) {
      expect(kid).toHaveTextContent(text);
    }
    expect(screen.getByRole('link', { name: 'Sam Student' })).toHaveAttribute(
      'href',
      '/steamx/teacher/deliveries/d1/students/st1',
    );
  });

  it('sorts by least progress and sends the search to whichever list is shown', async () => {
    renderPage('?q=sam');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort by' }), 'completion');
    expect(mocks.useStudentProgressList).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: 'sam', sort: 'completion' }),
      true,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Removed' }));
    expect(mocks.useDeliveryEnrollments).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: 'sam', status: 'REMOVED' }),
      true,
    );
    expect(screen.queryByRole('combobox', { name: 'Sort by' })).not.toBeInTheDocument();
  });

  it('says when a search finds nobody', () => {
    mockProgress([]);
    renderPage('?q=zzz');
    expect(screen.getByText('No students match your search')).toBeInTheDocument();
  });

  it('names a single student it added, and counts several', async () => {
    renderPage();
    const picker = screen.getByRole('combobox', { name: 'Search students to enroll' });
    mocks.enroll.mockResolvedValue({ enrolled: 1, reactivated: 0, alreadyEnrolled: 0 });
    await userEvent.click(picker);
    await userEvent.click(screen.getByRole('option', { name: /Pia Park/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Enroll 1 student' }));
    expect(mocks.toastSuccess).toHaveBeenLastCalledWith('Pia Park added');

    mocks.enroll.mockResolvedValue({ enrolled: 2, reactivated: 0, alreadyEnrolled: 0 });
    for (const name of [/Pia Park/, /Quinn Reyes/]) {
      await userEvent.click(picker);
      await userEvent.click(screen.getByRole('option', { name }));
    }
    await userEvent.click(screen.getByRole('button', { name: 'Enroll 2 students' }));
    expect(mocks.toastSuccess).toHaveBeenLastCalledWith('2 students enrolled');
  });

  it('warns before leaving with picked students', async () => {
    renderPage();
    await userEvent.click(screen.getByRole('combobox', { name: 'Search students to enroll' }));
    await userEvent.click(screen.getByRole('option', { name: /Pia Park/ }));
    await userEvent.click(screen.getByRole('link', { name: 'Leave page' }));
    expect(screen.getByRole('dialog', { name: 'Leave without enrolling?' })).toBeInTheDocument();
  });

  it('opens Add class for this delivery', async () => {
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Add class' }));
    expect(screen.getByRole('dialog', { name: 'Add class stub' })).toHaveTextContent('class:d1');
  });

  it('asks for confirmation with a warning before removing', async () => {
    mocks.remove.mockResolvedValue(undefined);
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Remove Sam Student' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Their work and grades are kept');
    expect(mocks.remove).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove student' }));
    await waitFor(() => {
      expect(mocks.remove).toHaveBeenCalledWith({ deliveryId: 'd1', studentId: 'st1' });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Sam Student removed');
  });

  it('reactivates a removed student through the enroll endpoint', async () => {
    mocks.enroll.mockResolvedValue({ enrolled: 0, reactivated: 1, alreadyEnrolled: 0 });
    renderPage('?status=ALL');
    await userEvent.click(screen.getByRole('button', { name: 'Reactivate' }));
    await waitFor(() => {
      expect(mocks.enroll).toHaveBeenCalledWith({
        deliveryId: 'd1',
        body: { studentIds: ['st2'] },
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Rae Removed is active again');
  });

  it.each([
    [
      'SUBSCRIPTION_EXPIRED',
      403,
      "This school's subscription for this course is no longer active.",
    ],
    ['DELIVERY_NOT_ACTIVE', 409, 'This delivery is inactive.'],
    ['STUDENT_NOT_ACTIVE', 409, 'This student is inactive.'],
  ])('shows the %s error from the server on reactivate', async (code, status, message) => {
    mocks.enroll.mockRejectedValue(new ApiError(status, 'raw', { code }));
    renderPage('?status=ALL');
    await userEvent.click(screen.getByRole('button', { name: 'Reactivate' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('shows ENROLLMENT_NOT_ACTIVE when removing a completed enrollment is rejected', async () => {
    mocks.remove.mockRejectedValue(new ApiError(409, 'raw', { code: 'ENROLLMENT_NOT_ACTIVE' }));
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Remove Sam Student' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove student' }),
    );
    expect(await screen.findByText('Completed enrollments cannot be removed.')).toBeInTheDocument();
  });

  it('blocks enroll and reactivate but keeps Remove enabled when the delivery is locked', async () => {
    mocks.remove.mockResolvedValue(undefined);
    mockDelivery({ data: { ...delivery, status: 'INACTIVE' } });
    renderPage('?status=ALL');
    expect(screen.getByText(/delivery is inactive/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reactivate' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Enroll students' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Search students to enroll' })).toBeDisabled();

    const removeButton = screen.getByRole('button', { name: 'Remove' });
    expect(removeButton).toBeEnabled();
    await userEvent.click(removeButton);
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove student' }),
    );
    await waitFor(() => {
      expect(mocks.remove).toHaveBeenCalledWith({ deliveryId: 'd1', studentId: 'st1' });
    });
  });

  it('also blocks enroll and reactivate when the subscription has ended', () => {
    mockDelivery({ data: { ...delivery, subscriptionActive: false } });
    renderPage('?status=ALL');
    expect(screen.getByRole('button', { name: 'Reactivate' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeEnabled();
  });

  it('renders the delivery tabs with Students active', () => {
    renderPage();
    const tabs = screen.getByRole('navigation', { name: 'Delivery sections' });
    expect(within(tabs).getByRole('link', { name: 'Students' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(tabs).getByRole('link', { name: 'Lessons' })).not.toHaveAttribute('aria-current');
  });

  it('offers Reset password only for active enrollments, never removed ones', () => {
    renderPage('?status=ALL');
    expect(screen.getAllByRole('button', { name: /Reset password for/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Reset password for Sam Student' })).toBeEnabled();
    expect(
      screen.queryByRole('button', { name: 'Reset password for Rae Removed' }),
    ).not.toBeInTheDocument();
  });

  it('opens the admin reset dialog for the chosen student and unmounts it on close', async () => {
    renderPage();
    expect(screen.queryByRole('dialog', { name: 'Reset stub' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reset password for Sam Student' }));
    expect(screen.getByRole('dialog', { name: 'Reset stub' })).toHaveTextContent(
      'reset:st1:Sam Student:SCH-SAM001',
    );
    await userEvent.click(screen.getByRole('button', { name: 'close' }));
    expect(screen.queryByRole('dialog', { name: 'Reset stub' })).not.toBeInTheDocument();
  });

  it('marks students who still have a temporary password', () => {
    mockProgress([
      student({ mustChangePassword: true }),
      student({ id: 'st3', name: 'New Kid', mustChangePassword: false }),
    ]);
    renderPage();
    expect(screen.getAllByText('Temporary password')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Sam Student' }).closest('li')).toHaveTextContent(
      'Temporary password',
    );
  });

  it('reloads the list after a reset, so the badge shows', async () => {
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Reset password for Sam Student' }));
    await userEvent.click(screen.getByRole('button', { name: 'reset done' }));
    expect(mocks.invalidateProgress).toHaveBeenCalledOnce();
  });

  it('links Create student to the delivery create page', () => {
    renderPage();
    expect(screen.getByRole('link', { name: 'Create student' })).toHaveAttribute(
      'href',
      '/steamx/teacher/deliveries/d1/students/new',
    );
  });
});
