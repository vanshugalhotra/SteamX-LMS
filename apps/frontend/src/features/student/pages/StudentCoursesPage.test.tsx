import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchAllStudentCourses, fetchStudentDashboardCourses } from '../api/api';
import type { StudentDashboardCourse } from '../model/dashboard-types';
import { StudentCoursesPage } from './StudentCoursesPage';

vi.mock('../api/api', () => ({
  fetchAllStudentCourses: vi.fn(),
  fetchStudentDashboardCourses: vi.fn(),
}));
const mockedFetchCourses = vi.mocked(fetchStudentDashboardCourses);
const mockedFetchDetails = vi.mocked(fetchAllStudentCourses);

const course = (
  title: string,
  overrides: Partial<StudentDashboardCourse> = {},
): StudentDashboardCourse => ({
  deliveryId: `delivery-${title}`,
  deliveryLabel: 'Grade 5 Blue',
  courseId: `course-${title}`,
  courseTitle: title,
  courseThumbnail: { key: 'robot' },
  state: 'IN_PROGRESS',
  completedLessons: 2,
  releasedLessons: 5,
  progressPercent: 40,
  nextLesson: {
    lessonId: 'lesson-next',
    moduleId: 'module-1',
    title: 'Build a circuit',
    moduleTitle: 'Circuits',
  },
  assignmentsToDo: 0,
  nextDueAt: null,
  ...overrides,
});
const ended = course('Archery', {
  state: 'ACCESS_ENDED',
  completedLessons: 0,
  releasedLessons: 0,
  progressPercent: 0,
  nextLesson: null,
});

function renderCourses() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <StudentCoursesPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedFetchCourses.mockReset();
  mockedFetchDetails.mockReset();
  mockedFetchDetails.mockResolvedValue([]);
});

describe('StudentCoursesPage', () => {
  it('shows the progress of an ended course without letting the student open it', async () => {
    mockedFetchCourses.mockResolvedValue([ended]);
    mockedFetchDetails.mockResolvedValue([
      {
        deliveryId: ended.deliveryId,
        course: {
          id: ended.courseId,
          title: 'Archery',
          thumbnail: { key: 'robot' },
          description: null,
        },
        label: 'Grade 5 Blue',
        academicYear: '2025-26',
        totalLessons: 4,
        completedLessons: 3,
        subscriptionActive: false,
      },
    ]);
    renderCourses();

    expect(await screen.findByText('3 of 4 released lessons done')).toBeInTheDocument();
    expect(screen.getByText('No open courses right now. Ask your teacher.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
