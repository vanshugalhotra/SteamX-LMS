import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import {
  fetchAllStudentCourses,
  fetchStudentDashboardAssignments,
  fetchStudentDashboardCourses,
  fetchStudentDashboardRecentGrades,
} from '../api/api';
import type {
  StudentDashboardAssignment,
  StudentDashboardCourse,
  StudentDashboardRecentGrade,
} from '../model/dashboard-types';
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

const daysFromNow = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString();
};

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
const nothingReleased = course('Coding', { state: 'NOTHING_RELEASED', nextLesson: null });
const ended = course('Archery', { state: 'ACCESS_ENDED', nextLesson: null });

const assignment = (
  index: number,
  status: StudentDashboardAssignment['status'] = 'PENDING',
): StudentDashboardAssignment => ({
  assignmentId: `assignment-${String(index)}`,
  title: `Task ${String(index)}`,
  deliveryId: 'delivery-Robotics',
  deliveryLabel: 'Grade 5 Blue',
  courseTitle: 'Robotics',
  dueAt: daysFromNow(status === 'OVERDUE' ? -3 : 4),
  status,
  moduleId: null,
  lessonId: null,
});

const grade = (index: number): StudentDashboardRecentGrade => ({
  submissionId: `submission-${String(index)}`,
  assignmentId: `graded-${String(index)}`,
  assignmentTitle: `Graded task ${String(index)}`,
  deliveryId: 'delivery-Robotics',
  courseTitle: 'Robotics',
  gradePercent: 85.93,
  letter: 'A-',
  feedbackPreview: index === 1 ? 'Clear wiring.' : null,
  gradedAt: '2026-12-22T10:00:00.000Z',
  isAutoGraded: false,
});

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
const grades = () => within(screen.getByRole('region', { name: 'Latest grades' }));

beforeEach(() => {
  vi.resetAllMocks();
  mockedCourses.mockResolvedValue([course('Robotics'), upToDate]);
  mockedAssignments.mockResolvedValue({ total: 0, items: [] });
  mockedGrades.mockResolvedValue({ items: [] });
});

describe('StudentDashboardPage', () => {
  it('shows the next step, work, grades and courses, in that order', async () => {
    renderDashboard();
    await screen.findByRole('link', { name: 'Robotics' });

    expect(screen.getAllByRole('heading', { level: 2 }).map((item) => item.textContent)).toEqual([
      'Welcome back, Alex',
      'To do',
      'Latest grades',
      'My courses',
    ]);
    expect(fetchAllStudentCourses).not.toHaveBeenCalled();
  });

  it('shows loading states while the requests are pending', () => {
    mockedCourses.mockReturnValue(new Promise(vi.fn()));
    mockedAssignments.mockReturnValue(new Promise(vi.fn()));
    mockedGrades.mockReturnValue(new Promise(vi.fn()));
    renderDashboard();

    for (const name of ['your courses', 'your assignments', 'your latest grades']) {
      expect(screen.getByRole('status', { name: `Loading ${name}` })).toBeInTheDocument();
    }
  });

  it('leaves ended courses to the Courses page', async () => {
    mockedCourses.mockResolvedValue([course('Robotics'), ended]);
    renderDashboard();

    expect(await screen.findByRole('link', { name: 'Robotics' })).toBeInTheDocument();
    expect(screen.queryByText('Archery')).not.toBeInTheDocument();
  });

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

  it('shows one error when the courses fail', async () => {
    mockedCourses.mockRejectedValue(new Error('Network unavailable'));
    renderDashboard();

    expect(await screen.findByText(/We couldn't load your courses/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Retry' })).toHaveLength(1);
    expect(hero().queryByRole('status')).not.toBeInTheDocument();
  });

  it('does not offer a retry for forbidden access', async () => {
    mockedAssignments.mockRejectedValue(
      new ApiError(403, 'Forbidden', { code: 'PERMISSION_REQUIRED' }),
    );
    renderDashboard();

    expect(await toDo().findByText(/permission/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('links to sign-in when the session has ended', async () => {
    mockedGrades.mockRejectedValue(new ApiError(401, 'Unauthorized'));
    renderDashboard();

    expect(await grades().findByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      PATHS.login,
    );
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

  it('says start when no lesson is done yet', async () => {
    mockedCourses.mockResolvedValue([
      course('Robotics', { completedLessons: 0, progressPercent: 0 }),
    ]);
    renderDashboard();
    expect(await screen.findByText('Start your first lesson')).toBeInTheDocument();
  });

  it('points to the next assignment when all lessons are done', async () => {
    mockedCourses.mockResolvedValue([upToDate]);
    mockedAssignments.mockResolvedValue({ total: 1, items: [assignment(1)] });
    renderDashboard();

    expect(
      await screen.findByRole('link', { name: 'Next assignment Task 1 Due in 4 days' }),
    ).toHaveAttribute('href', PATHS.student.assignment('delivery-Robotics', 'assignment-1'));
  });

  it('waits for the to-do list before it says that all is done', async () => {
    mockedCourses.mockResolvedValue([upToDate]);
    mockedAssignments.mockReturnValue(new Promise(vi.fn()));
    renderDashboard();

    await screen.findByRole('link', { name: 'Design' });
    expect(hero().getByRole('status')).toHaveTextContent('Loading your next step…');
  });

  it.each([
    ['all lessons are done', [upToDate, nothingReleased], /You've done all released lessons/],
    ['nothing is released', [nothingReleased], /hasn't released any lessons yet/],
  ])('says so when %s', async (_case, courses, text) => {
    mockedCourses.mockResolvedValue(courses);
    renderDashboard();
    await waitFor(() => {
      expect(hero().getByText(text)).toBeInTheDocument();
    });
  });

  it.each([
    ['there are no courses', [], /You're not in any course yet/],
    ['all courses have ended', [ended], /Access to your courses has ended/],
  ])('shows nothing else when %s', async (_case, courses, text) => {
    mockedCourses.mockResolvedValue(courses);
    renderDashboard();

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);
  });
});

describe('to do', () => {
  it('shows five assignments with the same status as the Assignments page', async () => {
    mockedAssignments.mockResolvedValue({
      total: 14,
      items: [
        assignment(1, 'OVERDUE'),
        assignment(2, 'DUE_SOON'),
        ...[3, 4, 5, 6, 7, 8, 9, 10].map((index) => assignment(index)),
      ],
    });
    renderDashboard();

    expect(await screen.findByRole('heading', { name: 'To do · 14' })).toBeInTheDocument();
    const rows = toDo().getAllByRole('listitem');
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveTextContent('Task 1Robotics · Due 3 days agoOverdue');
    expect(rows[1]).toHaveTextContent('Task 2Robotics · Due in 4 daysTo do');
    expect(toDo().getByText('1 overdue.')).toBeInTheDocument();
    expect(toDo().getByRole('link', { name: 'Task 1' })).toHaveAttribute(
      'href',
      PATHS.student.assignment('delivery-Robotics', 'assignment-1'),
    );
    expect(toDo().getByRole('link', { name: 'See all 14 assignments to do' })).toHaveAttribute(
      'href',
      PATHS.student.assignments,
    );
  });

  it.each([
    [10, '10 overdue.'],
    [14, '10+ overdue.'],
  ])('counts overdue work when all 10 of %i are overdue', async (total, text) => {
    const items = Array.from({ length: 10 }, (_, index) => assignment(index, 'OVERDUE'));
    mockedAssignments.mockResolvedValue({ total, items });
    renderDashboard();
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('leaves out the late note and the link when they are not needed', async () => {
    mockedAssignments.mockResolvedValue({ total: 1, items: [assignment(1)] });
    renderDashboard();

    expect(await toDo().findByRole('link', { name: 'Task 1' })).toBeInTheDocument();
    expect(toDo().queryByText(/late work/)).not.toBeInTheDocument();
    expect(toDo().queryByRole('link', { name: /See all/ })).not.toBeInTheDocument();
  });
});

describe('latest grades', () => {
  it('shows the three newest with grade, feedback and a link to the work', async () => {
    mockedGrades.mockResolvedValue({ items: [1, 2, 3, 4, 5].map(grade) });
    renderDashboard();

    expect(await grades().findByRole('link', { name: 'Graded task 1' })).toHaveAttribute(
      'href',
      PATHS.student.assignment('delivery-Robotics', 'graded-1'),
    );
    expect(grades().getAllByRole('listitem')).toHaveLength(3);
    expect(grades().getAllByText('A- · 85%')).toHaveLength(3);
    expect(grades().getByText('Clear wiring.')).toBeInTheDocument();
    expect(grades().getByRole('link', { name: 'See all grades' })).toHaveAttribute(
      'href',
      PATHS.student.grades,
    );
  });

  it('says where grades will appear when there are none', async () => {
    renderDashboard();
    expect(await grades().findByText(/No grades yet/)).toBeInTheDocument();
  });
});
