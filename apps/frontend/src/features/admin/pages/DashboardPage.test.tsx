import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import { fetchAdminDashboardAttention, fetchAdminDashboardSummary } from '../dashboard/api/api';
import type { AdminDashboardAttention, AdminDashboardSummary } from '../dashboard/model/types';
import { DashboardPage } from './DashboardPage';

vi.mock('../dashboard/api/api', () => ({
  fetchAdminDashboardAttention: vi.fn(),
  fetchAdminDashboardSummary: vi.fn(),
}));

const summary: AdminDashboardSummary = {
  schoolsWithValidSubscription: 5,
  validSubscriptions: 30,
  activeTeachers: 10,
  activeStudents: 100,
};

const attention: AdminDashboardAttention = {
  expiringSubscriptions: {
    total: 25,
    items: [
      {
        schoolId: 'school-expiring',
        schoolName: 'Expiring School',
        courseId: 'course-math',
        courseTitle: 'Math',
        subscriptionId: 'subscription-expiring',
        endDate: '2026-12-29',
        daysLeft: 11,
      },
    ],
  },
  recentlyExpired: {
    total: 1,
    items: [
      {
        schoolId: 'school-expired',
        schoolName: 'Expired School',
        courseId: 'course-science',
        courseTitle: 'Science',
        subscriptionId: 'subscription-expired',
        endDate: '2026-12-14',
        daysSinceExpiry: 4,
      },
    ],
  },
  setupIncomplete: {
    total: 1,
    items: [
      {
        schoolId: 'school-setup',
        schoolName: 'Setup School',
        courseId: 'course-art',
        courseTitle: 'Art',
        subscriptionId: 'subscription-setup',
        deliveryId: null,
        reason: 'NO_TEACHER',
      },
    ],
  },
  deliveryCapReached: {
    total: 1,
    items: [
      {
        schoolId: 'school-cap',
        schoolName: 'Cap School',
        courseId: 'course-coding',
        courseTitle: 'Coding',
        subscriptionId: 'subscription-cap',
        activeDeliveries: 3,
        maxDeliveries: 3,
      },
    ],
  },
  problemAssets: {
    total: 1,
    items: [
      {
        assetId: 'asset-problem',
        title: 'Lesson video',
        type: 'VIDEO',
        reason: 'FAILED',
        since: '2026-12-17T10:00:00.000Z',
      },
    ],
  },
  storageCleanup: {
    pending: 2,
    oldestQueuedAt: '2026-12-17T10:00:00.000Z',
  },
};

let queryClient: QueryClient;

function renderDashboard() {
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <DashboardPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('DashboardPage', () => {
  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    vi.mocked(fetchAdminDashboardSummary).mockReset().mockResolvedValue(summary);
    vi.mocked(fetchAdminDashboardAttention).mockReset().mockResolvedValue(attention);
  });

  afterEach(() => {
    queryClient.clear();
  });

  it('shows a loading state while the server data is pending', async () => {
    vi.mocked(fetchAdminDashboardSummary).mockReturnValue(
      new Promise((resolve) => {
        setTimeout(() => {
          resolve(summary);
        }, 40);
      }),
    );
    vi.mocked(fetchAdminDashboardAttention).mockReturnValue(
      new Promise((resolve) => {
        setTimeout(() => {
          resolve(attention);
        }, 40);
      }),
    );

    renderDashboard();

    expect(screen.getByRole('status', { name: 'Loading dashboard summary' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading attention items' })).toBeInTheDocument();
    expect(
      await screen.findByRole('link', {
        name: 'Schools with valid subscriptions: 5. View schools',
      }),
    ).toBeInTheDocument();
  });

  it('maps server counts, preserves total-versus-returned counts, and links to existing admin pages', async () => {
    renderDashboard();

    const schoolsCard = await screen.findByRole('link', {
      name: 'Schools with valid subscriptions: 5. View schools',
    });
    expect(schoolsCard).toHaveAttribute('href', PATHS.admin.schools);
    expect(
      screen.getByRole('link', { name: 'Valid subscriptions: 30. View subscriptions' }),
    ).toHaveAttribute('href', PATHS.admin.subscriptions);
    const teachersCard = screen.getByRole('link', { name: 'Active teachers: 10. View teachers' });
    expect(teachersCard).toHaveAttribute('href', PATHS.admin.teachers);
    const studentsCard = screen.getByRole('link', { name: 'Active students: 100. View students' });
    expect(studentsCard).toHaveAttribute('href', PATHS.admin.students);
    expect(schoolsCard.querySelector('svg g')).toHaveClass('fill-logo-blue');
    expect(schoolsCard.querySelector('svg')?.parentElement).toHaveClass('bg-coral-200');
    expect(
      screen
        .getByRole('link', { name: 'Valid subscriptions: 30. View subscriptions' })
        .querySelector('svg g'),
    ).toHaveClass('fill-logo-magenta');
    expect(
      screen
        .getByRole('link', { name: 'Valid subscriptions: 30. View subscriptions' })
        .querySelector('svg')?.parentElement,
    ).toHaveClass('bg-teal-200');
    expect(teachersCard.querySelector('svg g')).toHaveClass('fill-logo-red');
    expect(teachersCard.querySelector('svg')?.parentElement).toHaveClass('bg-yellow-200');
    expect(studentsCard.querySelector('svg g')).toHaveClass('fill-logo-cyan');
    expect(studentsCard.querySelector('svg')?.parentElement).toHaveClass('bg-magenta-200');

    expect(screen.getByText('Showing 1 of 25 reported')).toBeInTheDocument();
    expect(screen.getByText('Valid, not expiring soon')).toBeInTheDocument();
    expect(screen.getByText('5', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('31 tracked')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Expired School.*Science.*Ended/ })).toHaveAttribute(
      'href',
      PATHS.admin.subscriptionEdit('subscription-expired'),
    );
    expect(screen.getByRole('link', { name: /Expiring School.*Math.*Ends/ })).toHaveAttribute(
      'href',
      PATHS.admin.subscriptionEdit('subscription-expiring'),
    );
    expect(
      screen.getByRole('link', { name: /Cap School.*3 of 3 active deliveries/ }),
    ).toHaveAttribute('href', PATHS.admin.subscriptionEdit('subscription-cap'));
    expect(screen.getByRole('link', { name: /Setup School.*No active teacher/ })).toHaveAttribute(
      'href',
      PATHS.admin.schoolEdit('school-setup'),
    );
    expect(screen.getByRole('link', { name: /Lesson video/ })).toHaveAttribute(
      'href',
      PATHS.admin.assetView('asset-problem'),
    );
    expect(screen.getByText(/Oldest queued/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open storage cleanup' })).toHaveAttribute(
      'href',
      PATHS.admin.assets,
    );
    expect(screen.queryByText(/cleanup entry #/i)).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.tab();
    expect(document.activeElement).toBe(schoolsCard);
  });

  it('uses the sidebar icon system and keeps category rows neutral beneath colored priority headers', async () => {
    renderDashboard();

    const attentionPanel = await screen.findByRole('region', { name: 'Needs attention' });
    const laneHeader = within(attentionPanel).getByRole('heading', {
      name: 'Act now',
    }).parentElement;
    expect(laneHeader).toHaveClass('bg-coral-100');

    for (const [title, iconBackground, countBackground] of [
      ['Recently expired', 'bg-coral-200', 'bg-brand-coral'],
      ['Delivery cap reached', 'bg-coral-200', 'bg-brand-coral'],
      ['Expiring subscriptions', 'bg-yellow-200', 'bg-brand-accent'],
      ['Incomplete setup', 'bg-magenta-200', 'bg-brand-tertiary'],
      ['Problem assets', 'bg-yellow-200', 'bg-brand-accent'],
      ['Storage cleanup', 'bg-teal-200', 'bg-brand-secondary'],
    ]) {
      const heading = within(attentionPanel).getByRole('heading', { name: title });
      const categoryHeader = heading.parentElement;
      expect(categoryHeader).not.toHaveClass('bg-coral-100', 'bg-yellow-100', 'bg-teal-100');
      expect(categoryHeader?.querySelector('svg')?.parentElement).toHaveClass(iconBackground);
      expect(categoryHeader?.querySelector('[aria-label$="total"]')).toHaveClass(countBackground);
      expect(heading.closest('section')).not.toHaveClass('border-t-4');
    }
  });

  it('shows partial counts without fabricating list entries and treats zero values as real data', async () => {
    vi.mocked(fetchAdminDashboardSummary).mockResolvedValue({
      schoolsWithValidSubscription: 0,
      validSubscriptions: 2,
      activeTeachers: 0,
      activeStudents: 0,
    });
    vi.mocked(fetchAdminDashboardAttention).mockResolvedValue({
      ...attention,
      expiringSubscriptions: { total: 3, items: [] },
      recentlyExpired: { total: 2, items: [] },
      setupIncomplete: { total: 0, items: [] },
      deliveryCapReached: { total: 0, items: [] },
      problemAssets: { total: 0, items: [] },
      storageCleanup: { pending: 0, oldestQueuedAt: null },
    });

    renderDashboard();

    expect(
      await screen.findByRole('link', {
        name: 'Schools with valid subscriptions: 0. View schools',
      }),
    ).toHaveAttribute('href', PATHS.admin.schools);
    expect(screen.getByText('Showing 0 of 3 reported')).toBeInTheDocument();
    expect(
      screen.getByText('No detail rows were returned for the 3 reported items.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Valid, not expiring soon')).toBeInTheDocument();
    expect(screen.getByText('Not available')).toBeInTheDocument();
    expect(screen.queryByText(/pending cleanup entries/)).not.toBeInTheDocument();
    expect(
      screen.getByText('No end-date details were returned for 5 reported subscriptions.'),
    ).toBeInTheDocument();
  });

  it('shows an all-clear state for zero totals and empty item lists', async () => {
    vi.mocked(fetchAdminDashboardSummary).mockResolvedValue({
      schoolsWithValidSubscription: 0,
      validSubscriptions: 0,
      activeTeachers: 0,
      activeStudents: 0,
    });
    vi.mocked(fetchAdminDashboardAttention).mockResolvedValue({
      expiringSubscriptions: { total: 0, items: [] },
      recentlyExpired: { total: 0, items: [] },
      setupIncomplete: { total: 0, items: [] },
      deliveryCapReached: { total: 0, items: [] },
      problemAssets: { total: 0, items: [] },
      storageCleanup: { pending: 0, oldestQueuedAt: null },
    });

    renderDashboard();

    expect(
      await screen.findByText('All clear across subscriptions, setup, and assets.'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('All clear')).toHaveLength(6);
    expect(screen.getAllByLabelText('0 total')).toHaveLength(6);
    expect(screen.getByText('0 tracked')).toBeInTheDocument();
    const zeroCount = screen
      .getByRole('heading', { name: 'Recently expired' })
      .parentElement?.querySelector('[aria-label$="total"]');
    expect(zeroCount).toHaveClass('bg-gray-100');
  });

  it('offers retry for retryable failures and recovers when the request succeeds', async () => {
    vi.mocked(fetchAdminDashboardSummary)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(summary);
    renderDashboard();

    const retry = (await screen.findAllByRole('button', { name: 'Try again' }))[0];
    expect(screen.getAllByRole('alert')[0]).toHaveTextContent(
      "We couldn't load this dashboard data.",
    );
    await userEvent.setup().click(retry);

    await waitFor(() => {
      expect(
        screen.getByRole('link', { name: 'Schools with valid subscriptions: 5. View schools' }),
      ).toBeInTheDocument();
    });
    expect(fetchAdminDashboardSummary).toHaveBeenCalledTimes(2);
  });

  it('provides a sign-in path for an expired session', async () => {
    vi.mocked(fetchAdminDashboardSummary).mockRejectedValue(new ApiError(401, 'Unauthorized'));
    renderDashboard();

    expect(
      await screen.findByText('Your session has ended. Sign in again to view the admin dashboard.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', PATHS.login);
  });

  it('reports forbidden dashboard access without suggesting that reauthentication will grant access', async () => {
    vi.mocked(fetchAdminDashboardSummary).mockRejectedValue(new ApiError(403, 'Forbidden'));
    renderDashboard();

    expect(
      await screen.findByText(
        'Admin dashboard access is unavailable for this account. Contact an administrator if you believe this is a mistake.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument();
  });
});
