import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Subscription } from '../model/types';

const { useSubscriptionsMock, schoolSearchMock, useCoursesMock, useRevokeSubscriptionMock } =
  vi.hoisted(() => ({
    useSubscriptionsMock: vi.fn(),
    schoolSearchMock: vi.fn(),
    useCoursesMock: vi.fn(),
    useRevokeSubscriptionMock: vi.fn(),
  }));

vi.mock('../queries', () => ({
  useSubscriptions: useSubscriptionsMock,
  useRevokeSubscription: useRevokeSubscriptionMock,
}));
vi.mock('@/components/ui/confirm-dialog', () => ({
  ConfirmDialog: () => null,
}));
vi.mock('@/features/admin/courses/queries', () => ({
  useCourses: useCoursesMock,
  useCourseSearch: () => ({
    options: [{ value: '22222222-2222-4222-8222-222222222222', label: 'Robotics' }],
    isPending: false,
    isError: false,
  }),
}));
vi.mock('@/features/admin/schools/queries', () => ({
  useSchoolNames: () => new Map(),
  useAnySchoolSearch: schoolSearchMock,
  useAnySchoolSearchWhenEnabled: schoolSearchMock,
}));

import { SubscriptionsPage } from './SubscriptionsPage';
import { PATHS } from '@/lib/paths';

const subscription: Subscription = {
  id: 'subscription-1',
  schoolId: '11111111-1111-4111-8111-111111111111',
  courseId: '22222222-2222-4222-8222-222222222222',
  schoolName: 'Greenfield School',
  courseTitle: 'Robotics',
  startDate: '2026-11-01',
  endDate: '2027-06-30',
  maxDeliveries: 4,
  createdAt: '2026-10-25T00:00:00.000Z',
  status: 'ACTIVE',
  activeDeliveries: 2,
};

describe('SubscriptionsPage', () => {
  beforeEach(() => {
    useSubscriptionsMock.mockReset().mockReturnValue({
      data: { items: [subscription], page: 1, limit: 6, total: 1 },
      isPending: false,
      isError: false,
      isPlaceholderData: false,
      refetch: vi.fn(),
    });
    useCoursesMock.mockReset().mockReturnValue({
      data: { items: [{ id: '22222222-2222-4222-8222-222222222222', title: 'Robotics' }] },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    useRevokeSubscriptionMock.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    schoolSearchMock.mockReturnValue({
      options: [{ value: '11111111-1111-4111-8111-111111111111', label: 'Greenfield School' }],
      isPending: false,
      isError: false,
    });
  });

  it('shows subscription terms, delivery usage, and lifecycle status', () => {
    render(
      <TestRouter>
        <SubscriptionsPage />
      </TestRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Subscriptions' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New subscription' })).toHaveAttribute(
      'href',
      PATHS.admin.subscriptionNew,
    );
    expect(screen.queryByText('Matching terms')).not.toBeInTheDocument();
    expect(screen.getByText('Greenfield School')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Robotics' })).toBeInTheDocument();
    expect(screen.getByText('1 Nov 2026 – 30 Jun 2027')).toBeInTheDocument();
    expect(screen.getByText(/2 of 4\s+deliveries/)).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Active deliveries used' })).toHaveAttribute(
      'aria-valuenow',
      '2',
    );
    expect(screen.getByText('Active', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Renew' })).toHaveAttribute(
      'href',
      PATHS.admin.subscriptionRenew(subscription.id),
    );
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute(
      'href',
      PATHS.admin.subscriptionEdit(subscription.id),
    );
    expect(screen.getByRole('button', { name: 'Revoke' })).toBeEnabled();
  });

  it('distinguishes an empty directory from an empty filtered result', async () => {
    const user = userEvent.setup();
    useSubscriptionsMock.mockReturnValue({
      data: { items: [], page: 1, limit: 6, total: 0 },
      isPending: false,
      isError: false,
      isPlaceholderData: false,
      refetch: vi.fn(),
    });

    render(
      <TestRouter>
        <SubscriptionsPage />
      </TestRouter>,
    );

    expect(screen.getByText('No subscriptions yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Active' }));
    await waitFor(() => {
      expect(screen.getByText('No subscriptions match your filters')).toBeInTheDocument();
    });
  });

  it('requests the selected status, school, and course filters', async () => {
    const user = userEvent.setup();

    render(
      <TestRouter>
        <SubscriptionsPage />
      </TestRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Upcoming' }));
    await user.click(screen.getByRole('combobox', { name: 'Filter by school' }));
    await user.click(screen.getByRole('option', { name: 'Greenfield School' }));
    await user.click(screen.getByRole('button', { name: 'Robotics' }));

    await waitFor(() => {
      expect(useSubscriptionsMock).toHaveBeenLastCalledWith({
        sort: 'start',
        page: 1,
        limit: 6,
        schoolId: '11111111-1111-4111-8111-111111111111',
        courseId: '22222222-2222-4222-8222-222222222222',
        status: 'UPCOMING',
      });
    });
  });

  it('lets the header search select a course filter', async () => {
    const user = userEvent.setup();

    render(
      <TestRouter>
        <SubscriptionsPage />
      </TestRouter>,
    );

    await user.type(
      screen.getByRole('searchbox', { name: 'Search by course or school' }),
      'Robotics',
    );
    await user.click(
      within(screen.getByRole('list', { name: 'Course and school search results' })).getByRole(
        'button',
        { name: 'Robotics (Course)' },
      ),
    );

    await waitFor(() => {
      expect(useSubscriptionsMock).toHaveBeenLastCalledWith({
        sort: 'start',
        page: 1,
        limit: 6,
        schoolId: undefined,
        courseId: '22222222-2222-4222-8222-222222222222',
        status: undefined,
      });
    });
  });
});
