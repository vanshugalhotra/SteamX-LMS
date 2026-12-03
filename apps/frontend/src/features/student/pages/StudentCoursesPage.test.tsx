import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';
import { fetchStudentCourses } from '../api/api';
import type { StudentLearningCourse } from '../model/types';
import { StudentCoursesPage } from './StudentCoursesPage';

vi.mock('../api/api', () => ({ fetchStudentCourses: vi.fn() }));
const mockedFetchStudentCourses = vi.mocked(fetchStudentCourses);

const course: StudentLearningCourse = {
  deliveryId: 'delivery-1',
  course: { id: 'course-1', title: 'Robotics', description: null },
  label: 'Grade 5 Blue',
  academicYear: '2026-27',
  totalLessons: 5,
  completedLessons: 5,
  subscriptionActive: true,
};
const page = (items: StudentLearningCourse[], pageNumber = 1, total = items.length) => ({
  items,
  page: pageNumber,
  limit: 20,
  total,
});

function renderCourses() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <StudentCoursesPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedFetchStudentCourses.mockReset();
  mockedFetchStudentCourses.mockResolvedValue(page([course]));
});

describe('StudentCoursesPage', () => {
  it('renders empty state when the API returns no enrolled courses', async () => {
    mockedFetchStudentCourses.mockResolvedValue(page([]));
    renderCourses();
    expect(await screen.findByText('No courses available')).toBeInTheDocument();
  });

  it('loads the next server page and preserves returned course values', async () => {
    const user = userEvent.setup();
    mockedFetchStudentCourses
      .mockResolvedValueOnce(page([course], 1, 21))
      .mockResolvedValueOnce(page([{ ...course, deliveryId: 'delivery-2' }], 2, 21));
    renderCourses();

    expect(await screen.findByText('Showing 1-20 of 21')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Course pagination' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View Robotics' })).toHaveAttribute(
      'href',
      PATHS.student.course(course.deliveryId),
    );
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Showing 21-21 of 21')).toBeInTheDocument();
    expect(mockedFetchStudentCourses).toHaveBeenLastCalledWith(2);
  });
});
