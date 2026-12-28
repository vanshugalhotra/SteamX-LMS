import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';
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
  it('tells a student without courses who to ask', async () => {
    mockedFetchCourses.mockResolvedValue([]);
    renderCourses();
    expect(await screen.findByText("You're not in any course yet")).toBeInTheDocument();
    expect(screen.getByText('Ask your teacher to add you.')).toBeInTheDocument();
  });

  it('puts courses to work on first and ended courses last', async () => {
    mockedFetchCourses.mockResolvedValue([
      ended,
      course('Biology', { state: 'UP_TO_DATE', nextLesson: null }),
      course('Coding', { state: 'NOTHING_RELEASED', releasedLessons: 0, nextLesson: null }),
      course('Drones'),
    ]);
    renderCourses();

    await screen.findByText('Drones');
    // No level is skipped below the page title, and ended courses sit under "Access ended".
    expect(screen.getAllByRole('heading', { level: 2 }).map((item) => item.textContent)).toEqual([
      'Drones',
      'Coding',
      'Biology',
      'Access ended',
    ]);
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('Archery');
  });

  it('opens the next lesson from the button and the course page from the title', async () => {
    mockedFetchCourses.mockResolvedValue([
      course('Drones'),
      course('Robotics', { completedLessons: 0, progressPercent: 0 }),
    ]);
    renderCourses();

    expect(
      await screen.findByRole('link', { name: 'Continue Drones: Build a circuit' }),
    ).toHaveAttribute('href', PATHS.student.lesson('delivery-Drones', 'lesson-next'));
    expect(screen.getByRole('link', { name: 'Drones' })).toHaveAttribute(
      'href',
      PATHS.student.course('delivery-Drones'),
    );
    expect(screen.getByRole('link', { name: 'Start Robotics: Build a circuit' })).toBeVisible();
  });

  it('shows the progress of an ended course without letting the student open it', async () => {
    mockedFetchCourses.mockResolvedValue([ended]);
    mockedFetchDetails.mockResolvedValue([
      {
        deliveryId: ended.deliveryId,
        course: { id: ended.courseId, title: 'Archery', description: null },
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

  it('marks only the first course in progress as up next', async () => {
    mockedFetchCourses.mockResolvedValue([course('Drones'), course('Robotics')]);
    renderCourses();

    const [first] = await screen.findAllByRole('article');
    expect(screen.getAllByText('Up next')).toHaveLength(1);
    expect(within(first).getByText('Up next')).toBeInTheDocument();
  });

  it('names the stage of each course, so colour is never the only sign', async () => {
    mockedFetchCourses.mockResolvedValue([
      course('Drones'),
      course('Robotics', { completedLessons: 0, progressPercent: 0 }),
      course('Biology', { state: 'UP_TO_DATE', nextLesson: null }),
      course('Coding', { state: 'NOTHING_RELEASED', releasedLessons: 0, nextLesson: null }),
    ]);
    renderCourses();

    const cards = await screen.findAllByRole('article');
    ['In progress', 'Not started', 'No lessons yet', 'Up to date'].forEach((label, index) => {
      expect(within(cards[index]).getByText(label)).toBeInTheDocument();
    });
  });

  it('keeps lessons done and work to do apart', async () => {
    mockedFetchCourses.mockResolvedValue([
      course('Biology', { state: 'UP_TO_DATE', nextLesson: null, assignmentsToDo: 1 }),
    ]);
    renderCourses();

    expect(await screen.findByText('All lessons done')).toBeInTheDocument();
    expect(screen.getByText('1 assignment to do · No due date')).toBeInTheDocument();
  });

  it('shows work to do only when there is some', async () => {
    const dueAt = new Date();
    dueAt.setDate(dueAt.getDate() + 5);
    mockedFetchCourses.mockResolvedValue([
      course('Drones', { assignmentsToDo: 1, nextDueAt: dueAt.toISOString() }),
      course('Robotics'),
    ]);
    renderCourses();

    expect(await screen.findByText('1 assignment to do · Due in 5 days')).toBeInTheDocument();
    expect(screen.getAllByText(/to do/)).toHaveLength(1);
  });

  it('says that only the oldest work is that late', async () => {
    const dueAt = new Date();
    dueAt.setDate(dueAt.getDate() - 10);
    mockedFetchCourses.mockResolvedValue([
      course('Drones', { assignmentsToDo: 5, nextDueAt: dueAt.toISOString() }),
      course('Robotics', { assignmentsToDo: 1, nextDueAt: dueAt.toISOString() }),
    ]);
    renderCourses();

    expect(
      await screen.findByText('5 assignments to do · oldest was due 10 days ago'),
    ).toBeInTheDocument();
    expect(screen.getByText('1 assignment to do · Due 10 days ago')).toBeInTheDocument();
  });

  it('still shows the cards when the extra details fail to load', async () => {
    mockedFetchCourses.mockResolvedValue([course('Drones')]);
    mockedFetchDetails.mockRejectedValue(new Error('Unavailable'));
    renderCourses();
    expect(await screen.findByRole('link', { name: 'Drones' })).toBeInTheDocument();
  });
});
