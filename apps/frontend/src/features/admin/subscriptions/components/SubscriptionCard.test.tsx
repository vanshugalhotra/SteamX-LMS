import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestRouter } from '@/test/TestRouter';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Subscription } from '../model/types';

const { revokeMutateAsync, toastSuccess, toastError, useRevokeSubscriptionMock } = vi.hoisted(
  () => ({
    revokeMutateAsync: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
    useRevokeSubscriptionMock: vi.fn(),
  }),
);

vi.mock('../queries', () => ({
  useRevokeSubscription: useRevokeSubscriptionMock,
}));
vi.mock('sonner', () => ({
  toast: { success: toastSuccess, error: toastError },
}));
vi.mock('@/components/ui/confirm-dialog', () => ({
  ConfirmDialog: ({
    open,
    title,
    description,
    confirmLabel,
    onConfirm,
  }: {
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
  }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        <p>{description}</p>
        <button type="button" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    ) : null,
}));

import { SubscriptionCard } from './SubscriptionCard';
import { PATHS } from '@/lib/paths';

const subscription: Subscription = {
  id: 'subscription-1',
  schoolId: 'school-1',
  courseId: 'course-1',
  schoolName: 'Greenfield School',
  courseTitle: 'Robotics',
  courseThumbnail: { key: 'robot' },
  startDate: '2026-11-01',
  endDate: '2027-06-30',
  maxDeliveries: 4,
  createdAt: '2026-10-25T00:00:00.000Z',
  status: 'ACTIVE',
  activeDeliveries: 2,
  nextTerm: null,
};

function renderCard(item = subscription) {
  return render(
    <TestRouter>
      <SubscriptionCard subscription={item} />
    </TestRouter>,
  );
}

async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Actions for Robotics, Greenfield School' }));
}

describe('SubscriptionCard actions', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime('2026-12-26T12:00:00Z');
    revokeMutateAsync.mockReset().mockResolvedValue(null);
    toastSuccess.mockReset();
    toastError.mockReset();
    useRevokeSubscriptionMock.mockReturnValue({
      mutateAsync: revokeMutateAsync,
      isPending: false,
    });
  });

  afterEach(() => vi.useRealTimers());

  it('links to editing and confirms before revoking', async () => {
    const user = userEvent.setup();
    renderCard();

    expect(screen.getByRole('link', { name: 'Robotics' })).toHaveAttribute(
      'href',
      PATHS.admin.subscriptionEdit(subscription.id),
    );
    await openMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: 'Revoke' }));
    expect(
      screen.getByRole('dialog', { name: 'Revoke Robotics for Greenfield School?' }),
    ).toHaveTextContent("2 active deliveries lose access right away. This can't be undone.");
    expect(revokeMutateAsync).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Revoke subscription' }));

    await waitFor(() => {
      expect(revokeMutateAsync).toHaveBeenCalledWith(subscription.id);
    });
    expect(toastSuccess).toHaveBeenCalledWith('Subscription revoked');
  });

  it('does not offer revoke for expired subscriptions', async () => {
    const user = userEvent.setup();
    renderCard({ ...subscription, status: 'EXPIRED', activeDeliveries: null });

    expect(
      screen.getByRole('link', { name: 'Renew Robotics for Greenfield School' }),
    ).toHaveAttribute('href', PATHS.admin.subscriptionRenew(subscription.id));
    await openMenu(user);
    expect(await screen.findByRole('menuitem', { name: 'Renew' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Revoke' })).not.toBeInTheDocument();
  });
});
