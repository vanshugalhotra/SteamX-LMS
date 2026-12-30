import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
    expect(screen.getByRole('button', { name: 'Good to know' })).toHaveFocus();
    await user.tab();
    expect(document.activeElement).toBe(schoolsCard);
  });
});
