import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, todayInIndia } from '@/features/admin/subscriptions/model/dates';
import { fetchDeliveries, fetchDeliveryReleaseOutline } from '@/features/deliveries/api/api';
import type { Delivery } from '@/features/deliveries/model/types';
import { PATHS } from '@/lib/paths';
import type { Paginated } from '@/lib/pagination';
import { fetchTeacherDashboardDeliveries } from '../dashboard/api/api';
import type { TeacherDashboardDelivery } from '../dashboard/model/types';
import { TeacherDeliveriesPage } from './TeacherDeliveriesPage';

vi.mock('@/features/deliveries/api/api', () => ({
  fetchDeliveries: vi.fn(),
  fetchDeliveryReleaseOutline: vi.fn(),
}));
vi.mock('../dashboard/api/api', () => ({ fetchTeacherDashboardDeliveries: vi.fn() }));

const mockedFetchDeliveries = vi.mocked(fetchDeliveries);
const mockedFetchSummaries = vi.mocked(fetchTeacherDashboardDeliveries);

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
const summary: TeacherDashboardDelivery = {
  deliveryId: 'delivery-1',
  label: 'Grade 5 Blue',
  academicYear: '2026-27',
  courseId: 'course-1',
  courseTitle: 'Robotics',
  schoolId: 'school-1',
  schoolName: 'North School',
  enrolledStudents: 23,
  averageProgressPercent: 50,
  ungradedSubmissions: 5,
  releasedLessons: 1,
  totalLessons: 2,
  releaseNudge: null,
  subscriptionActive: true,
  subscriptionEndsOn: null,
};

function pageOf(items: Delivery[], over: Partial<Paginated<Delivery>> = {}): Paginated<Delivery> {
  return { items, page: 1, limit: 21, total: items.length, ...over };
}

function renderPage(search = '') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={[`${PATHS.teacher.deliveries}${search}`]}>
      <QueryClientProvider client={queryClient}>
        <TeacherDeliveriesPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.mocked(fetchDeliveryReleaseOutline).mockReset();
  mockedFetchDeliveries.mockReset().mockResolvedValue(pageOf([delivery]));
  mockedFetchSummaries.mockReset().mockResolvedValue([summary]);
});

describe('TeacherDeliveriesPage list', () => {
  it('shows a loading state', () => {
    mockedFetchDeliveries.mockReturnValue(new Promise<Paginated<Delivery>>(vi.fn()));
    renderPage();
    expect(screen.getByRole('status', { name: 'Loading deliveries' })).toBeInTheDocument();
  });

  it('offers retry after an error', async () => {
    mockedFetchDeliveries.mockRejectedValueOnce(new Error('Network error'));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Grade 5 Blue · 2026-27')).toBeInTheDocument();
  });

  it('shows active deliveries first', async () => {
    renderPage();
    await screen.findByText('Grade 5 Blue · 2026-27');
    expect(mockedFetchDeliveries).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 21, status: 'ACTIVE' }),
    );
  });

  it('reads the search, filter and page from the URL', async () => {
    renderPage('?q=robo&status=INACTIVE&page=2');
    await waitFor(() => {
      expect(mockedFetchDeliveries).toHaveBeenCalledWith(
        expect.objectContaining({ page: 2, q: 'robo', status: 'INACTIVE' }),
      );
    });
    expect(screen.getByRole('searchbox', { name: 'Search my deliveries' })).toHaveValue('robo');
  });

  it('searches on the server', async () => {
    renderPage();
    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Search my deliveries' }),
      '2026-27',
    );
    await waitFor(() => {
      expect(mockedFetchDeliveries).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, q: '2026-27', status: 'ACTIVE' }),
      );
    });
  });

  it('loads the next page', async () => {
    mockedFetchDeliveries.mockResolvedValue(pageOf([delivery], { total: 22 }));
    renderPage();
    await screen.findByText('Showing 1-21 of 22');
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(mockedFetchDeliveries).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    });
  });

  it('offers all deliveries when none is active, then says who can add the teacher', async () => {
    mockedFetchDeliveries.mockResolvedValue(pageOf([]));
    renderPage();
    expect(await screen.findByText('No active deliveries')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show all' }));
    expect(await screen.findByText('No deliveries yet')).toBeInTheDocument();
    expect(screen.getByText('Ask your SteamX admin to add you to a delivery.')).toBeInTheDocument();
  });

  it('clears a search without results', async () => {
    mockedFetchDeliveries.mockResolvedValue(pageOf([]));
    renderPage('?q=nothing');
    await userEvent.click(await screen.findByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('searchbox', { name: 'Search my deliveries' })).toHaveValue('');
  });
});

describe('TeacherDeliveriesPage cards', () => {
  it('shows students, work to grade and lesson progress from one request', async () => {
    renderPage();
    const card = await screen.findByRole('article');

    expect(
      await within(card).findByRole('link', { name: `5 to grade in ${delivery.displayName}` }),
    ).toHaveAttribute('href', PATHS.teacher.deliveryAssignments(delivery.id));
    expect(card).toHaveTextContent('24 students · 5 to grade');
    expect(within(card).getByText('1 of 2 lessons released')).toBeInTheDocument();
    expect(mockedFetchSummaries).toHaveBeenCalledTimes(1);
    expect(fetchDeliveryReleaseOutline).not.toHaveBeenCalled();
  });

  it('links to the delivery and its three tabs', async () => {
    renderPage();
    for (const [name, path] of [
      ['Open', PATHS.teacher.delivery(delivery.id)],
      ['Lessons in', PATHS.teacher.delivery(delivery.id)],
      ['Students in', PATHS.teacher.deliveryStudents(delivery.id)],
      ['Assignments in', PATHS.teacher.deliveryAssignments(delivery.id)],
    ]) {
      expect(
        await screen.findByRole('link', { name: `${name} ${delivery.displayName}` }),
      ).toHaveAttribute('href', path);
    }
  });

  it('says when students cannot open any lesson', async () => {
    mockedFetchSummaries.mockResolvedValue([
      { ...summary, releasedLessons: 0, releaseNudge: 'NOTHING_RELEASED' },
    ]);
    renderPage();
    expect(
      await screen.findByText('Nothing released yet. Students see no lessons.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it.each([
    [10, 'Subscription ends in 10 days. Finish grading before then.'],
    [1, 'Subscription ends in 1 day. Finish grading before then.'],
    [0, 'Subscription ends today. Finish grading before then.'],
  ])('warns when the subscription ends in %i days', async (days, text) => {
    mockedFetchSummaries.mockResolvedValue([
      { ...summary, subscriptionEndsOn: addDays(todayInIndia(), days) },
    ]);
    renderPage();
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('keeps the card without grading and lesson numbers when there is no summary', async () => {
    mockedFetchSummaries.mockRejectedValue(new Error('Network error'));
    mockedFetchDeliveries.mockResolvedValue(pageOf([{ ...delivery, status: 'INACTIVE' }]));
    renderPage('?status=INACTIVE');
    const card = await screen.findByRole('article');
    expect(card).toHaveTextContent('24 students');
    expect(card).toHaveTextContent('Inactive');
    expect(card).not.toHaveTextContent('to grade');
    expect(within(card).queryByRole('progressbar')).not.toBeInTheDocument();
  });
});
