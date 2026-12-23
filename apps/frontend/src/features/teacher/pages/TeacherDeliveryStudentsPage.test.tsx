import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { ApiError } from '@/lib/api-client';
import type { Delivery, DeliveryEnrollment } from '@/features/admin/deliveries/model/types';

const mocks = vi.hoisted(() => ({
  useDelivery: vi.fn(),
  useDeliveryEnrollments: vi.fn(),
  enroll: vi.fn(),
  remove: vi.fn(),
  refreshPicker: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { success: mocks.toastSuccess } }));
vi.mock('@/features/deliveries/queries', () => ({ useDelivery: mocks.useDelivery }));
vi.mock('@/features/admin/deliveries/queries', () => ({
  useDeliveryEnrollments: mocks.useDeliveryEnrollments,
  useEnrollDeliveryStudents: () => ({ mutateAsync: mocks.enroll, isPending: false }),
  useRemoveDeliveryStudent: () => ({ mutateAsync: mocks.remove, isPending: false }),
}));
// The admin reset dialog has its own tests; a stub exposes the props this page passes it.
vi.mock('@/features/admin/users/components/ResetCredentialDialog', () => ({
  ResetCredentialDialog: (props: {
    user: { id: string; name: string; steamxId: string };
    onClose: () => void;
  }) => (
    <div role="dialog" aria-label="Reset stub">
      reset:{props.user.id}:{props.user.name}:{props.user.steamxId}
      <button type="button" onClick={props.onClose}>
        close
      </button>
    </div>
  ),
}));
vi.mock('../enrollments/queries', () => ({
  useEnrollableStudentSearch: () => ({ options: [], isPending: false, isError: false }),
  useInvalidateEnrollableStudents: () => mocks.refreshPicker,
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

function mockRoster(items: DeliveryEnrollment[] | undefined, over: Record<string, unknown> = {}) {
  mocks.useDeliveryEnrollments.mockReturnValue({
    data: items && { page: 1, limit: 20, total: items.length, items },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
    ...over,
  });
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/steamx/teacher/deliveries/d1/students']}>
      <Routes>
        <Route
          path="/steamx/teacher/deliveries/:id/students"
          element={<TeacherDeliveryStudentsPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockDelivery();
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
    expect(
      screen.getByText(
        "We couldn't find what you were looking for. It may have been removed, or you may not have access.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('shows a retryable error when the roster fails to load', async () => {
    const refetch = vi.fn();
    mockRoster(undefined, { isError: true, refetch });
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(refetch).toHaveBeenCalled();
  });

  it('shows the empty state', () => {
    mockRoster([]);
    renderPage();
    expect(screen.getByText('No students enrolled yet.')).toBeInTheDocument();
  });

  it('asks for confirmation with a warning before removing, then refreshes', async () => {
    mocks.remove.mockResolvedValue(undefined);
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('no longer be able to reset their password');
    expect(mocks.remove).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove student' }));
    await waitFor(() => {
      expect(mocks.remove).toHaveBeenCalledWith({ deliveryId: 'd1', studentId: 'st1' });
    });
    expect(mocks.refreshPicker).toHaveBeenCalled();
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Student removed');
  });

  it('reactivates a removed student through the enroll endpoint and refreshes', async () => {
    mocks.enroll.mockResolvedValue({ enrolled: 0, reactivated: 1, alreadyEnrolled: 0 });
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Reactivate' }));
    await waitFor(() => {
      expect(mocks.enroll).toHaveBeenCalledWith({
        deliveryId: 'd1',
        body: { studentIds: ['st2'] },
      });
    });
    expect(mocks.refreshPicker).toHaveBeenCalled();
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Student reactivated');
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
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Reactivate' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(mocks.refreshPicker).not.toHaveBeenCalled();
  });

  it('shows ENROLLMENT_NOT_ACTIVE when removing a completed enrollment is rejected', async () => {
    mocks.remove.mockRejectedValue(new ApiError(409, 'raw', { code: 'ENROLLMENT_NOT_ACTIVE' }));
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove student' }),
    );
    expect(await screen.findByText('Completed enrollments cannot be removed.')).toBeInTheDocument();
  });

  it('blocks enroll and reactivate but keeps Remove enabled when the delivery is locked', async () => {
    mocks.remove.mockResolvedValue(undefined);
    mockDelivery({ data: { ...delivery, status: 'INACTIVE' } });
    renderPage();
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
    renderPage();
    expect(screen.getByRole('button', { name: 'Reactivate' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeEnabled();
  });

  it('renders Overview | Students tabs with Students active', () => {
    renderPage();
    const tabs = screen.getByRole('navigation', { name: 'Delivery sections' });
    expect(within(tabs).getByRole('link', { name: 'Students' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(tabs).getByRole('link', { name: 'Overview' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('offers Reset password only for active enrollments, never removed ones', () => {
    renderPage();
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

  it('links Create student to the delivery create page', () => {
    renderPage();
    expect(screen.getByRole('link', { name: 'Create student' })).toHaveAttribute(
      'href',
      '/steamx/teacher/deliveries/d1/students/new',
    );
  });
});
