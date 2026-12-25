import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import type { Delivery } from '../model/types';

const { updateStatusMock, deleteMock, toastSuccess } = vi.hoisted(() => ({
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
vi.mock('@/components/ui/confirm-dialog', async () => {
  const { ConfirmDialogMock } = await import('@/test/mocks/confirm-dialog');
  return { ConfirmDialog: ConfirmDialogMock };
});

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
  createdAt: '2026-11-18T00:00:00.000Z',
  updatedAt: '2026-11-18T00:00:00.000Z',
};

function renderCard() {
  return render(
    <TestRouter>
      <DeliveryCard delivery={delivery} schoolName="North School" />
    </TestRouter>,
  );
}

describe('DeliveryCard', () => {
  beforeEach(() => {
    updateStatusMock.mockReset().mockResolvedValue({ ...delivery, status: 'INACTIVE' });
    deleteMock.mockReset();
    toastSuccess.mockReset();
  });

  it('confirms before deactivating a delivery', async () => {
    const user = userEvent.setup();
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Deactivate' }));
    expect(updateStatusMock).not.toHaveBeenCalled();
    expect(screen.getByText('Deactivate Robotics - Grade 5 Blue - 2026-27?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Confirm Deactivate delivery' }));

    expect(updateStatusMock).toHaveBeenCalledWith({ id: 'delivery-1', status: 'INACTIVE' });
    expect(toastSuccess).toHaveBeenCalledWith('Delivery deactivated');
  });

  it('confirms before activating an inactive delivery', async () => {
    const user = userEvent.setup();
    const inactiveDelivery = { ...delivery, status: 'INACTIVE' as const };
    updateStatusMock.mockResolvedValue({ ...inactiveDelivery, status: 'ACTIVE' });
    render(
      <TestRouter>
        <DeliveryCard delivery={inactiveDelivery} schoolName="North School" />
      </TestRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Activate' }));
    expect(
      screen.getByText(
        'Activating requires a published course, a current subscription, and available delivery capacity.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm Activate delivery' }));

    expect(updateStatusMock).toHaveBeenCalledWith({ id: 'delivery-1', status: 'ACTIVE' });
    expect(toastSuccess).toHaveBeenCalledWith('Delivery activated');
  });

  it('shows an error when the status update fails', async () => {
    const user = userEvent.setup();
    updateStatusMock.mockRejectedValue(new Error('Request failed'));
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Deactivate' }));
    await user.click(screen.getByRole('button', { name: 'Confirm Deactivate delivery' }));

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
    await user.click(screen.getByRole('button', { name: 'Confirm Delete' }));

    expect(deleteMock).toHaveBeenCalledExactlyOnceWith('delivery-1');
    expect(toastSuccess).toHaveBeenCalledWith('Delivery deleted');
  });

  it('explains why a delivery in use cannot be deleted', async () => {
    const user = userEvent.setup();
    deleteMock.mockRejectedValue(new ApiError(409, 'x', { code: 'RESOURCE_IN_USE' }));
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Confirm Delete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Deactivate it instead.');
  });

  it('links to separate teacher and student management pages', () => {
    renderCard();

    expect(screen.getByRole('link', { name: 'Teachers' })).toHaveAttribute(
      'href',
      '/steamx/admin/deliveries/delivery-1/teachers',
    );
    expect(screen.getByRole('link', { name: 'Students' })).toHaveAttribute(
      'href',
      '/steamx/admin/deliveries/delivery-1/students',
    );
  });
});
