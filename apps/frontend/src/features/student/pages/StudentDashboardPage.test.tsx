import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';
import {
  fetchStudentDashboardAssignments,
  fetchStudentDashboardCourses,
  fetchStudentDashboardRecentGrades,
} from '../api/api';
import type { StudentDashboardCourse } from '../model/dashboard-types';
import { StudentDashboardPage } from './StudentDashboardPage';

vi.mock('../api/api', () => ({
  fetchAllStudentCourses: vi.fn(),
  fetchStudentDashboardAssignments: vi.fn(),
  fetchStudentDashboardCourses: vi.fn(),
  fetchStudentDashboardRecentGrades: vi.fn(),
}));
vi.mock('@/features/auth/queries', () => ({ useSession: () => ({ name: 'Alex Student' }) }));

const mockedCourses = vi.mocked(fetchStudentDashboardCourses);
const mockedAssignments = vi.mocked(fetchStudentDashboardAssignments);
const mockedGrades = vi.mocked(fetchStudentDashboardRecentGrades);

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
const upToDate = course('Design', { state: 'UP_TO_DATE', nextLesson: null });

function renderDashboard() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <StudentDashboardPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const hero = () => within(screen.getByRole('region', { name: 'Welcome back, Alex' }));
const toDo = () => within(screen.getByRole('region', { name: /^To do/ }));

beforeEach(() => {
  vi.resetAllMocks();
  mockedCourses.mockResolvedValue([course('Robotics'), upToDate]);
  mockedAssignments.mockResolvedValue({ total: 0, items: [] });
  mockedGrades.mockResolvedValue({ items: [] });
});

describe('StudentDashboardPage', () => {
  it('keeps the other sections when one fails, and retries only that one', async () => {
    mockedAssignments.mockRejectedValueOnce(new Error('Network unavailable'));
    const user = userEvent.setup();
    renderDashboard();

    expect(await toDo().findByText(/We couldn't load your assignments/)).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Robotics' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await toDo().findByText('All done! Nothing to hand in.')).toBeInTheDocument();
    expect(mockedAssignments).toHaveBeenCalledTimes(2);
    expect(mockedCourses).toHaveBeenCalledOnce();
    expect(mockedGrades).toHaveBeenCalledOnce();
  });
});

describe('next step', () => {
  it('opens the next lesson of the first course in progress, as the API orders them', async () => {
    mockedCourses.mockResolvedValue([upToDate, course('Robotics'), course('Astronomy')]);
    renderDashboard();

    expect(
      await screen.findByRole('link', {
        name: '40% Continue with your next lesson Build a circuit Robotics',
      }),
    ).toHaveAttribute('href', PATHS.student.lesson('delivery-Robotics', 'lesson-next'));
  });

  it('waits for the to-do list before it says that all is done', async () => {
    mockedCourses.mockResolvedValue([upToDate]);
    mockedAssignments.mockReturnValue(new Promise(vi.fn()));
    renderDashboard();

    await screen.findByRole('link', { name: 'Design' });
    expect(hero().getByRole('status')).toHaveTextContent('Loading your next step…');
  });
});
