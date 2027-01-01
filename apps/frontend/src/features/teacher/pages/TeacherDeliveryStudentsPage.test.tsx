import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Link, Route, Routes, useLocation } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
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
  schoolName: 'Green Valley School',
  course: { id: 'c1', title: 'Science', thumbnail: { key: 'robot' } },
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

/** Opens the menu of one student and returns the named action. */
async function menuAction(student: string, action: string) {
  await userEvent.click(screen.getByRole('button', { name: `Actions for ${student}` }));
  return screen.findByRole('menuitem', { name: action });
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
  it('asks for confirmation with a warning before removing', async () => {
    mocks.remove.mockResolvedValue(undefined);
    renderPage();
    await userEvent.click(await menuAction('Sam Student', 'Remove from delivery'));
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
    await userEvent.click(screen.getByRole('button', { name: 'Re-enroll' }));
    await waitFor(() => {
      expect(mocks.enroll).toHaveBeenCalledWith({
        deliveryId: 'd1',
        body: { studentIds: ['st2'] },
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Rae Removed is enrolled again');
  });

  it('blocks enroll and reactivate but keeps Remove enabled when the delivery is locked', async () => {
    mocks.remove.mockResolvedValue(undefined);
    mockDelivery({ data: { ...delivery, status: 'INACTIVE' } });
    renderPage('?status=ALL');
    expect(screen.getByText(/delivery is inactive/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Re-enroll' })).toBeDisabled();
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

  it('also blocks enroll and reactivate when the subscription has ended', async () => {
    mockDelivery({ data: { ...delivery, subscriptionActive: false } });
    renderPage('?status=ALL');
    expect(screen.getByRole('button', { name: 'Re-enroll' })).toBeDisabled();
    expect(await menuAction('Sam Student', 'Remove from delivery')).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('offers Reset password only for active enrollments, never removed ones', async () => {
    renderPage('?status=ALL');
    expect(
      screen.queryByRole('button', { name: 'Actions for Rae Removed' }),
    ).not.toBeInTheDocument();
    expect(await menuAction('Sam Student', 'Reset password')).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});
