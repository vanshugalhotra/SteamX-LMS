import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import type { Delivery } from '../model/types';

const { updateStatusMock, deleteMock, toastSuccess, useSubscriptionsMock } = vi.hoisted(() => ({
  useSubscriptionsMock: vi.fn(),
  deleteMock: vi.fn(),
  updateStatusMock: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { success: toastSuccess } }));
vi.mock('../queries', () => ({
  useUpdateDeliveryStatus: () => ({ mutateAsync: updateStatusMock, isPending: false }),
  useDeleteDelivery: () => ({ mutateAsync: deleteMock }),
  useCreateDelivery: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateDeliveryLabel: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/features/admin/subscriptions/queries', () => ({
  useSubscriptions: useSubscriptionsMock,
}));
// Has its own tests; here it would only need more query mocks.
vi.mock('./DeliveryFormDialog', () => ({ DeliveryFormDialog: () => null }));
vi.mock('@/components/ui/action-menu', () => ({
  ActionMenu: ({ actions }: { actions: { label: string; onSelect: () => void }[] }) => (
    <div>
      {actions.map((action) => (
        <button key={action.label} type="button" onClick={action.onSelect}>
          {action.label}
        </button>
      ))}
    </div>
  ),
}));
import { DeliveryCard } from './DeliveryCard';

const delivery: Delivery = {
  id: 'delivery-1',
  schoolId: 'school-1',
  course: { id: 'course-1', title: 'Robotics' },
  label: 'Grade 5 Blue',
  academicYear: '2026-27',
  status: 'ACTIVE',
  displayName: 'Robotics - Grade 5 Blue - 2026-27',
  subscriptionActive: true,
  activeTeachers: [{ id: 'teacher-1', name: 'Ava Rivers' }],
  activeStudentCount: 24,
  createdAt: '2026-11-18T00:00:00.000Z',
  updatedAt: '2026-11-18T00:00:00.000Z',
};

function renderCard(changes: Partial<Delivery> = {}) {
  return render(
    <TestRouter>
      <DeliveryCard delivery={{ ...delivery, ...changes }} schoolName="North School" />
    </TestRouter>,
  );
}

const getDeleteDialog = () => screen.getByRole('dialog', { name: /^Delete/ });

function mockSubscription(
  subscription: { activeDeliveries: number; maxDeliveries: number } | undefined,
) {
  useSubscriptionsMock.mockReturnValue({
    data: { items: subscription ? [{ id: 'subscription-1', ...subscription }] : [] },
    isPending: false,
  });
}

describe('DeliveryCard', () => {
  beforeEach(() => {
    updateStatusMock.mockReset().mockResolvedValue({ ...delivery, status: 'INACTIVE' });
    deleteMock.mockReset();
    toastSuccess.mockReset();
    mockSubscription({ activeDeliveries: 2, maxDeliveries: 5 });
  });

  it('confirms before deactivating a delivery', async () => {
    const user = userEvent.setup();
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Deactivate' }));
    expect(updateStatusMock).not.toHaveBeenCalled();
    expect(
      screen.getByRole('dialog', { name: 'Deactivate Robotics - Grade 5 Blue - 2026-27?' }),
    ).toHaveTextContent(
      "24 students lose access until you activate it again. Their work and grades are kept. Teachers can't release lessons, enroll or grade while it is inactive. Activating it again needs a current subscription with room.",
    );

    await user.click(screen.getByRole('button', { name: 'Deactivate delivery' }));

    expect(updateStatusMock).toHaveBeenCalledWith({ id: 'delivery-1', status: 'INACTIVE' });
    expect(toastSuccess).toHaveBeenCalledWith('Delivery deactivated');
  });

  it('confirms before activating an inactive delivery', async () => {
    const user = userEvent.setup();
    renderCard({ status: 'INACTIVE' });

    await user.click(screen.getByRole('button', { name: 'Activate' }));
    expect(screen.getByText('2 of 5 deliveries in use.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Activate delivery' }));

    expect(updateStatusMock).toHaveBeenCalledWith({ id: 'delivery-1', status: 'ACTIVE' });
    expect(toastSuccess).toHaveBeenCalledWith('Delivery activated');
  });

  it('stops an activation the subscription has no room for, and links to the fixes', async () => {
    const user = userEvent.setup();
    mockSubscription({ activeDeliveries: 1, maxDeliveries: 1 });
    renderCard({ status: 'INACTIVE' });

    await user.click(screen.getByRole('button', { name: 'Activate' }));

    expect(screen.getByRole('dialog', { name: /^Activate/ })).toHaveTextContent(
      '1 of 1 in use. Deactivate another delivery or raise the limit.',
    );
    expect(screen.getByRole('button', { name: 'Activate delivery' })).toBeDisabled();
    expect(screen.getByRole('link', { name: 'View active deliveries' })).toHaveAttribute(
      'href',
      '/steamx/admin/deliveries?schoolId=school-1&courseId=course-1&status=ACTIVE',
    );
    expect(screen.getByRole('link', { name: 'Edit subscription' })).toHaveAttribute(
      'href',
      '/steamx/admin/subscriptions/subscription-1/edit',
    );
  });

  it('stops an activation without a current subscription', async () => {
    const user = userEvent.setup();
    mockSubscription(undefined);
    renderCard({ status: 'INACTIVE' });

    await user.click(screen.getByRole('button', { name: 'Activate' }));

    expect(screen.getByRole('dialog', { name: /^Activate/ })).toHaveTextContent(
      'No current subscription for this course.',
    );
    expect(screen.getByRole('button', { name: 'Activate delivery' })).toBeDisabled();
  });

  it('leaves the decision to the API when the subscription check fails', async () => {
    const user = userEvent.setup();
    useSubscriptionsMock.mockReturnValue({ data: undefined, isPending: false });
    renderCard({ status: 'INACTIVE' });

    await user.click(screen.getByRole('button', { name: 'Activate' }));

    expect(screen.getByRole('button', { name: 'Activate delivery' })).toBeEnabled();
  });

  it('shows who runs it and how many students it has', () => {
    const { unmount } = renderCard();
    expect(screen.getByText('Ava Rivers')).toBeInTheDocument();
    expect(screen.getByText('24 students')).toBeInTheDocument();
    unmount();

    renderCard({ activeTeachers: [], activeStudentCount: 0 });
    expect(screen.getByText('No active teacher')).toBeInTheDocument();
    expect(screen.getByText('No students')).toBeInTheDocument();
  });

  it('shows one status, and links a blocked delivery to its subscriptions', () => {
    const { unmount } = renderCard();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'View subscriptions' })).not.toBeInTheDocument();
    unmount();

    renderCard({ subscriptionActive: false });
    expect(screen.getByText('Blocked: no current subscription')).toBeInTheDocument();
    expect(screen.queryByText('Active')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View subscriptions' })).toHaveAttribute(
      'href',
      '/steamx/admin/subscriptions?schoolId=school-1&courseId=course-1&status=ALL',
    );
  });

  it('shows an error when the status update fails', async () => {
    const user = userEvent.setup();
    updateStatusMock.mockRejectedValue(new Error('Request failed'));
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Deactivate' }));
    await user.click(screen.getByRole('button', { name: 'Deactivate delivery' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong. Please try again, and contact support if it keeps happening.',
    );
  });

  it('deletes a delivery after confirmation', async () => {
    const user = userEvent.setup();
    deleteMock.mockResolvedValue(null);
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(deleteMock).not.toHaveBeenCalled();
    await user.click(within(getDeleteDialog()).getByRole('button', { name: 'Delete' }));

    expect(deleteMock).toHaveBeenCalledExactlyOnceWith('delivery-1');
    expect(toastSuccess).toHaveBeenCalledWith('Delivery deleted');
  });

  it('explains why a delivery in use cannot be deleted', async () => {
    const user = userEvent.setup();
    deleteMock.mockRejectedValue(
      new ApiError(409, 'x', {
        code: 'RESOURCE_IN_USE',
        details: { enrollments: 24, assignments: 1 },
      }),
    );
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(getDeleteDialog()).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This delivery has 24 students (current or removed) and 1 assignment, so it cannot be deleted. Deactivate it instead.',
    );
  });

  it('links to its teachers and students, and opens the students from the card', () => {
    renderCard();

    expect(screen.getByRole('link', { name: 'Robotics' })).toHaveAttribute(
      'href',
      '/steamx/admin/deliveries/delivery-1/students',
    );

    expect(screen.getByRole('link', { name: /^Teachers of .+/ })).toHaveAttribute(
      'href',
      '/steamx/admin/deliveries/delivery-1/teachers',
    );
    expect(screen.getByRole('link', { name: /^Students of .+/ })).toHaveAttribute(
      'href',
      '/steamx/admin/deliveries/delivery-1/students',
    );
  });
});
