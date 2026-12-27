import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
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
        deliveryId: 'delivery-setup',
        deliveryLabel: 'Grade 5 Green',
        hasActiveStudents: true,
        reason: 'NO_TEACHER',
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
        hasLiveFile: true,
        since: '2026-12-17T10:00:00.000Z',
      },
    ],
  },
  storageCleanup: {
    pending: 2,
    oldestQueuedAt: '2026-12-17T10:00:00.000Z',
  },
};

const nothingToDo: AdminDashboardAttention = {
  expiringSubscriptions: { total: 0, items: [] },
  recentlyExpired: { total: 0, items: [] },
  setupIncomplete: { total: 0, items: [] },
  problemAssets: { total: 0, items: [] },
  storageCleanup: { pending: 0, oldestQueuedAt: null },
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
        name: 'Schools with active subscriptions: 5. View schools',
      }),
    ).toBeInTheDocument();
  });

  it('maps server counts, preserves total-versus-returned counts, and links to existing admin pages', async () => {
    renderDashboard();

    const schoolsCard = await screen.findByRole('link', {
      name: 'Schools with active subscriptions: 5. View schools',
    });
    expect(schoolsCard).toHaveAttribute('href', `${PATHS.admin.schools}?status=ACTIVE`);
    expect(
      screen.getByRole('link', { name: 'Active subscriptions: 30. View subscriptions' }),
    ).toHaveAttribute('href', PATHS.admin.subscriptions);
    const teachersCard = screen.getByRole('link', { name: 'Active teachers: 10. View teachers' });
    expect(teachersCard).toHaveAttribute('href', `${PATHS.admin.teachers}?status=ACTIVE`);
    const studentsCard = screen.getByRole('link', { name: 'Active students: 100. View students' });
    expect(studentsCard).toHaveAttribute('href', `${PATHS.admin.students}?status=ACTIVE`);
    expect(schoolsCard.querySelector('svg g')).toHaveClass('fill-logo-blue');
    expect(schoolsCard.querySelector('svg')?.parentElement).toHaveClass('bg-coral-200');
    expect(
      screen
        .getByRole('link', { name: 'Active subscriptions: 30. View subscriptions' })
        .querySelector('svg g'),
    ).toHaveClass('fill-logo-magenta');
    expect(
      screen
        .getByRole('link', { name: 'Active subscriptions: 30. View subscriptions' })
        .querySelector('svg')?.parentElement,
    ).toHaveClass('bg-teal-200');
    expect(teachersCard.querySelector('svg g')).toHaveClass('fill-logo-red');
    expect(teachersCard.querySelector('svg')?.parentElement).toHaveClass('bg-yellow-200');
    expect(studentsCard.querySelector('svg g')).toHaveClass('fill-logo-cyan');
    expect(studentsCard.querySelector('svg')?.parentElement).toHaveClass('bg-magenta-200');

    expect(
      screen.getByText('1 of 25 are listed. The rest appear as you fix these.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Expired School.*Science.*Ended.*Renew/ }),
    ).toHaveAttribute('href', PATHS.admin.subscriptionRenew('subscription-expired'));
    expect(
      screen.getByRole('link', { name: /Expiring School.*Math.*Ends.*Renew/ }),
    ).toHaveAttribute('href', PATHS.admin.subscriptionRenew('subscription-expiring'));
    expect(
      screen.getByRole('link', { name: /Setup School.*Art · Grade 5 Green · No active teacher/ }),
    ).toHaveAttribute('href', PATHS.admin.deliveryTeachers('delivery-setup'));
    expect(screen.getByRole('link', { name: /Lesson video/ })).toHaveAttribute(
      'href',
      PATHS.admin.assetView('asset-problem'),
    );
    const user = userEvent.setup();
    await user.tab();
    expect(document.activeElement).toBe(schoolsCard);
  });

  it('counts what is left to fix and says what is not included', async () => {
    renderDashboard();

    // 25 expiring, 1 expired, 1 setup, 1 asset and one stuck cleanup, however many files it has.
    expect(
      await screen.findByText('29 things to fix. Inactive schools are not included.'),
    ).toBeInTheDocument();
  });

  it('says when a delivery has neither a teacher nor students', async () => {
    const [item] = attention.setupIncomplete.items;
    vi.mocked(fetchAdminDashboardAttention).mockResolvedValue({
      ...attention,
      setupIncomplete: { total: 1, items: [{ ...item, hasActiveStudents: false }] },
    });
    renderDashboard();

    expect(
      await screen.findByRole('link', { name: /No active teacher or students/ }),
    ).toHaveAttribute('href', PATHS.admin.deliveryTeachers('delivery-setup'));
  });

  it.each([
    ['FAILED', true, 'Replacement failed. The old file is still live.'],
    ['FAILED', false, 'Upload failed. There is no file to show.'],
    ['STUCK_PROCESSING', true, 'Replacement is taking too long. The old file is still live.'],
    ['STUCK_PROCESSING', false, 'Processing is taking too long.'],
  ] as const)('explains a %s asset (live file: %s)', async (reason, hasLiveFile, text) => {
    const [item] = attention.problemAssets.items;
    vi.mocked(fetchAdminDashboardAttention).mockResolvedValue({
      ...attention,
      problemAssets: { total: 1, items: [{ ...item, reason, hasLiveFile }] },
    });
    renderDashboard();

    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('shows 5 rows of a long list until asked for the rest', async () => {
    const [item] = attention.recentlyExpired.items;
    vi.mocked(fetchAdminDashboardAttention).mockResolvedValue({
      ...attention,
      recentlyExpired: {
        total: 7,
        items: Array.from({ length: 7 }, (_, index) => ({
          ...item,
          subscriptionId: `expired-${String(index)}`,
        })),
      },
    });
    const user = userEvent.setup();
    renderDashboard();

    expect(await screen.findAllByRole('link', { name: /Expired School/ })).toHaveLength(5);
    await user.click(screen.getByRole('button', { name: 'Show all 7' }));
    expect(screen.getAllByRole('link', { name: /Expired School/ })).toHaveLength(7);
    await user.click(screen.getByRole('button', { name: 'Show fewer' }));
    expect(screen.getAllByRole('link', { name: /Expired School/ })).toHaveLength(5);
  });

  it('always shows storage cleanup, as a problem once the oldest item has waited for a day', async () => {
    const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
    vi.mocked(fetchAdminDashboardAttention).mockResolvedValue({
      ...attention,
      storageCleanup: { pending: 2, oldestQueuedAt: hoursAgo(23) },
    });
    const { unmount } = renderDashboard();
    expect(await screen.findByRole('heading', { name: 'Problem assets' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Storage cleanup' })).not.toBeInTheDocument();
    expect(
      screen.getByText(/2 deleted files or folders waiting to be removed/),
    ).toBeInTheDocument();
    unmount();
    queryClient.clear();

    vi.mocked(fetchAdminDashboardAttention).mockResolvedValue({
      ...attention,
      storageCleanup: { pending: 2, oldestQueuedAt: hoursAgo(25) },
    });
    renderDashboard();
    expect(await screen.findByRole('heading', { name: 'Storage cleanup' })).toBeInTheDocument();
    expect(screen.getByText(/2 deleted files or folders still in storage/)).toBeInTheDocument();
    expect(screen.queryByText(/This is normal/)).not.toBeInTheDocument();
  });

  it('hides empty boxes and groups', async () => {
    vi.mocked(fetchAdminDashboardAttention).mockResolvedValue({
      ...nothingToDo,
      recentlyExpired: attention.recentlyExpired,
    });
    renderDashboard();

    expect(await screen.findByRole('region', { name: 'Act now' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Plan this week' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Problem assets' })).not.toBeInTheDocument();
    expect(screen.queryByText('All clear')).not.toBeInTheDocument();
  });

  it('shows one all-clear line when nothing is left', async () => {
    vi.mocked(fetchAdminDashboardAttention).mockResolvedValue(nothingToDo);
    renderDashboard();

    expect(await screen.findAllByText('All clear')).toHaveLength(1);
    expect(screen.getByText(/no deleted files waiting/)).toBeInTheDocument();
    expect(screen.queryByText(/to fix/)).not.toBeInTheDocument();
  });

  it('loads again when the admin comes back, even right after a fix', async () => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
    });
    const { unmount } = renderDashboard();
    await screen.findByRole('heading', { name: 'Recently expired' });
    unmount();

    vi.mocked(fetchAdminDashboardAttention).mockResolvedValue(nothingToDo);
    renderDashboard();

    expect(await screen.findByText('All clear')).toBeInTheDocument();
  });

  it('offers retry for retryable failures and recovers when the request succeeds', async () => {
    vi.mocked(fetchAdminDashboardSummary)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(summary);
    renderDashboard();

    const retry = (await screen.findAllByRole('button', { name: 'Retry' }))[0];
    expect(screen.getAllByRole('alert')[0]).toHaveTextContent("We couldn't load the totals.");
    await userEvent.setup().click(retry);

    await waitFor(() => {
      expect(
        screen.getByRole('link', { name: 'Schools with active subscriptions: 5. View schools' }),
      ).toBeInTheDocument();
    });
    expect(fetchAdminDashboardSummary).toHaveBeenCalledTimes(2);
  });

  it('provides a sign-in path for an expired session', async () => {
    vi.mocked(fetchAdminDashboardSummary).mockRejectedValue(new ApiError(401, 'Unauthorized'));
    renderDashboard();

    expect((await screen.findAllByRole('link', { name: 'Sign in' }))[0]).toHaveAttribute(
      'href',
      PATHS.login,
    );
  });

  it('reports forbidden dashboard access without suggesting that reauthentication will grant access', async () => {
    vi.mocked(fetchAdminDashboardSummary).mockRejectedValue(new ApiError(403, 'Forbidden'));
    renderDashboard();

    expect((await screen.findAllByText(/You don't have access to this\./))[0]).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument();
  });
});
