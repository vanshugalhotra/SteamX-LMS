import { render, screen, waitFor, within } from '@testing-library/react';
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

    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute(
      'href',
      PATHS.admin.subscriptionEdit(subscription.id),
    );
    await user.click(screen.getByRole('button', { name: 'Revoke' }));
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

  it('does not offer revoke for expired subscriptions', () => {
    renderCard({ ...subscription, status: 'EXPIRED', activeDeliveries: null });

    expect(screen.queryByRole('button', { name: 'Revoke' })).not.toBeInTheDocument();
  });

  it('shows usage only for the current term', () => {
    const { unmount } = renderCard();
    expect(screen.getByRole('link', { name: '2 of 4 deliveries' })).toHaveAttribute(
      'href',
      '/steamx/admin/deliveries?schoolId=school-1&courseId=course-1&status=ACTIVE',
    );
    expect(screen.queryByText('Limit reached')).not.toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Active deliveries used' })).toBeInTheDocument();
    unmount();

    renderCard({ ...subscription, status: 'UPCOMING', maxDeliveries: 1, activeDeliveries: null });
    expect(screen.getByText('Up to 1 delivery')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('says that an upcoming term is deleted, not revoked', async () => {
    const user = userEvent.setup();
    renderCard({ ...subscription, status: 'UPCOMING', activeDeliveries: null });

    await user.click(screen.getByRole('button', { name: 'Cancel term' }));
    const dialog = screen.getByRole('dialog', { name: 'Cancel this upcoming term?' });
    expect(dialog).toHaveTextContent('It will be deleted. Current access does not change.');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel term' }));

    expect(revokeMutateAsync).toHaveBeenCalledWith(subscription.id);
    expect(toastSuccess).toHaveBeenCalledWith('Upcoming term cancelled');
  });

  it.each([
    ['2026-12-31', 'Ends in 5 days'],
    ['2026-12-27', 'Ends in 1 day'],
    ['2026-12-26', 'Ends today'],
  ])('warns when a term ends on %s', (endDate, label) => {
    renderCard({ ...subscription, endDate });
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.getByText(/After the end date, students lose access/)).toBeInTheDocument();
  });

  it('shows a renewed term as safe and hides Renew', () => {
    renderCard({
      ...subscription,
      endDate: '2026-12-31',
      nextTerm: { startDate: '2027-01-01', endDate: '2027-04-24' },
    });
    expect(screen.getByText('Renewed until 24 Apr 2027')).toBeInTheDocument();
    expect(screen.queryByText(/^Ends/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Renew' })).not.toBeInTheDocument();
  });

  it('keeps the warning when the next term starts after a gap', () => {
    renderCard({
      ...subscription,
      endDate: '2026-12-31',
      nextTerm: { startDate: '2027-02-01', endDate: '2027-04-24' },
    });
    expect(screen.getByText('Ends in 5 days')).toBeInTheDocument();
    expect(screen.getByText('Next term: 1 Feb 2027 – 24 Apr 2027')).toBeInTheDocument();
  });

  it('marks a used-up limit', () => {
    renderCard({ ...subscription, maxDeliveries: 2 });
    expect(screen.getByText('Limit reached')).toBeInTheDocument();
  });

  it('tells how to restore access after the end', () => {
    renderCard({
      ...subscription,
      status: 'EXPIRED',
      endDate: '2026-11-30',
      activeDeliveries: null,
    });
    expect(screen.getByText('Renew to restore access. Nothing was deleted.')).toBeInTheDocument();
  });
});
