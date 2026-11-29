import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';
import type { Paginated } from '@/lib/pagination';
import { fetchStudentCourses } from '../api/api';
import type { StudentLearningCourse } from '../model/types';
import { StudentDashboardPage } from './StudentDashboardPage';

vi.mock('../api/api', () => ({ fetchStudentCourses: vi.fn() }));
const mockedFetchStudentCourses = vi.mocked(fetchStudentCourses);

const activeCourse: StudentLearningCourse = {
  deliveryId: 'delivery-active',
  course: { id: 'course-1', title: 'Robotics', description: 'Build and program robots.' },
  label: 'Grade 5 Blue',
  academicYear: '2026-27',
  totalLessons: 5,
  completedLessons: 2,
  subscriptionActive: true,
};
const inactiveCourse: StudentLearningCourse = {
  ...activeCourse,
  deliveryId: 'delivery-inactive',
  course: { id: 'course-2', title: 'Creative Coding', description: null },
  subscriptionActive: false,
};
const response = (items: StudentLearningCourse[]): Paginated<StudentLearningCourse> => ({
  items,
  page: 1,
  limit: 20,
  total: items.length,
});

function renderDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <StudentDashboardPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedFetchStudentCourses.mockReset();
  mockedFetchStudentCourses.mockResolvedValue(response([activeCourse]));
});

describe('StudentDashboardPage', () => {
  it('shows loading and empty states', async () => {
    mockedFetchStudentCourses.mockReturnValue(
      new Promise<Paginated<StudentLearningCourse>>(vi.fn()),
    );
    renderDashboard();
    expect(screen.getByRole('status', { name: 'Loading your dashboard' })).toBeInTheDocument();

    mockedFetchStudentCourses.mockReset();
    mockedFetchStudentCourses.mockResolvedValue(response([]));
    renderDashboard();
    expect(await screen.findByText('No courses available')).toBeInTheDocument();
  });

  it('renders API course progress and links active cards to the student course route', async () => {
    renderDashboard();

    const cardLink = await screen.findByRole('link', { name: 'Continue learning in Robotics' });
    expect(cardLink).toHaveAttribute('href', PATHS.student.course(activeCourse.deliveryId));
    expect(
      screen.getByRole('link', { name: 'Continue learning in Robotics, 40% complete' }),
    ).toHaveAttribute('href', PATHS.student.course(activeCourse.deliveryId));
    expect(cardLink).toHaveTextContent('Subscription active');
    expect(screen.getByRole('progressbar', { name: 'Robotics progress' })).toHaveAttribute(
      'aria-valuenow',
      '40',
    );
    expect(cardLink).toHaveTextContent('2 / 5 lessons completed');
    expect(cardLink).toHaveTextContent('Grade 5 Blue · 2026-27');
  });

  it('shows expired-access messaging and does not make inactive courses navigable', async () => {
    mockedFetchStudentCourses.mockResolvedValue(response([inactiveCourse]));
    renderDashboard();

    expect(
      await screen.findByText(
        'All course access is currently unavailable. Ask your school to renew the subscription.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Subscription inactive. Ask your school to renew it.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Subscription inactive')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Creative Coding/ })).not.toBeInTheDocument();
    expect(screen.getByText('Creative Coding').closest('article')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('offers retry after an API error', async () => {
    const user = userEvent.setup();
    mockedFetchStudentCourses
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce(response([activeCourse]));
    renderDashboard();

    expect(
      await screen.findByText("We couldn't load your courses. Please try again."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('link', { name: 'Continue learning in Robotics' }),
    ).toHaveAttribute('href', PATHS.student.course(activeCourse.deliveryId));
    expect(mockedFetchStudentCourses).toHaveBeenCalledTimes(2);
  });
});
