import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSession } from '@/features/auth/queries';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import type { StudentLearningCourse } from '../model/types';
import type {
  StudentDashboardAssignment,
  StudentDashboardAssignments,
  StudentDashboardCourse,
  StudentDashboardRecentGrades,
} from '../model/dashboard-types';
import {
  fetchAllStudentCourses,
  fetchStudentDashboardAssignments,
  fetchStudentDashboardCourses,
  fetchStudentDashboardRecentGrades,
} from '../api/api';
import { StudentDashboardPage } from './StudentDashboardPage';

vi.mock('../api/api', () => ({
  fetchAllStudentAssignments: vi.fn(),
  fetchAllStudentCourses: vi.fn(),
  fetchStudentAssignment: vi.fn(),
  fetchStudentAssignmentGrades: vi.fn(),
  fetchStudentCourses: vi.fn(),
  fetchStudentDashboardAssignments: vi.fn(),
  fetchStudentDashboardCourses: vi.fn(),
  fetchStudentDashboardRecentGrades: vi.fn(),
  fetchStudentDeliveryOutline: vi.fn(),
  fetchStudentDeliveryProgress: vi.fn(),
  fetchStudentLessonAssetAccess: vi.fn(),
  fetchStudentLessonContent: vi.fn(),
  completeStudentLesson: vi.fn(),
  submitStudentAssignment: vi.fn(),
}));

vi.mock('@/features/auth/queries', () => ({ useSession: vi.fn() }));

const mockedFetchAllCourses = vi.mocked(fetchAllStudentCourses);
const mockedFetchDashboardCourses = vi.mocked(fetchStudentDashboardCourses);
const mockedFetchDashboardAssignments = vi.mocked(fetchStudentDashboardAssignments);
const mockedFetchDashboardGrades = vi.mocked(fetchStudentDashboardRecentGrades);
const mockedUseSession = vi.mocked(useSession);

const nextLesson = {
  lessonId: 'lesson-next',
  moduleId: 'module-next',
  title: 'Build a circuit',
  moduleTitle: 'Circuits',
};

const activeCourse: StudentDashboardCourse = {
  deliveryId: 'delivery-active',
  deliveryLabel: 'Section A',
  courseId: 'course-robotics',
  courseTitle: 'Robotics',
  state: 'IN_PROGRESS',
  completedLessons: 2,
  releasedLessons: 5,
  progressPercent: 40,
  nextLesson,
};

const completedCourse: StudentDashboardCourse = {
  deliveryId: 'delivery-complete',
  deliveryLabel: 'Section B',
  courseId: 'course-design',
  courseTitle: 'Creative Design',
  state: 'UP_TO_DATE',
  completedLessons: 3,
  releasedLessons: 3,
  progressPercent: 100,
  nextLesson: null,
};

const learningCourseDetails: StudentLearningCourse[] = [
  {
    deliveryId: activeCourse.deliveryId,
    course: {
      id: activeCourse.courseId,
      title: activeCourse.courseTitle,
      description: 'Build and test simple circuits.',
    },
    label: activeCourse.deliveryLabel,
    academicYear: '2026-27',
    totalLessons: 40,
    completedLessons: 2,
    subscriptionActive: true,
  },
  {
    deliveryId: completedCourse.deliveryId,
    course: {
      id: completedCourse.courseId,
      title: completedCourse.courseTitle,
      description: null,
    },
    label: completedCourse.deliveryLabel,
    academicYear: '2026-27',
    totalLessons: 20,
    completedLessons: 3,
    subscriptionActive: true,
  },
];

const assignment = (
  index: number,
  status: StudentDashboardAssignment['status'],
): StudentDashboardAssignment => ({
  assignmentId: `assignment-${String(index)}`,
  title: `Circuit task ${String(index)}`,
  deliveryId: activeCourse.deliveryId,
  deliveryLabel: activeCourse.deliveryLabel,
  courseTitle: activeCourse.courseTitle,
  dueAt: '2026-12-20T12:00:00.000Z',
  status,
  moduleId: null,
  lessonId: null,
});

const assignmentData: StudentDashboardAssignments = {
  total: 14,
  items: [
    assignment(1, 'OVERDUE'),
    assignment(2, 'OVERDUE'),
    assignment(3, 'DUE_SOON'),
    assignment(4, 'DUE_SOON'),
    assignment(5, 'DUE_SOON'),
    ...Array.from({ length: 5 }, (_, index) => assignment(index + 6, 'PENDING')),
  ],
};

const gradeData: StudentDashboardRecentGrades = {
  items: [85, 100, 54, 78, 92].map((gradePercent, index) => ({
    submissionId: `submission-${String(index + 1)}`,
    assignmentId: `graded-assignment-${String(index + 1)}`,
    assignmentTitle: `Reviewed task ${String(index + 1)}`,
    deliveryId: activeCourse.deliveryId,
    courseTitle: activeCourse.courseTitle,
    gradePercent,
    level: ['4-', '4+', '1', '3+', '4'][index],
    feedbackPreview: null,
    gradedAt: `2026-12-${String(17 - index).padStart(2, '0')}T10:00:00.000Z`,
    isAutoGraded: true,
  })),
};

function renderDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <StudentDashboardPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return { ...view, queryClient };
}

beforeEach(() => {
  mockedUseSession.mockReturnValue({
    id: 'student-1',
    name: 'Student Example',
    steamxId: 'student-example',
    roleKey: 'student',
    schoolId: 'school-1',
    userType: 'STUDENT',
    mustChangePassword: false,
  });
  mockedFetchAllCourses.mockReset();
  mockedFetchDashboardCourses.mockReset();
  mockedFetchDashboardAssignments.mockReset();
  mockedFetchDashboardGrades.mockReset();
  mockedFetchAllCourses.mockResolvedValue(learningCourseDetails);
  mockedFetchDashboardCourses.mockResolvedValue([activeCourse, completedCourse]);
  mockedFetchDashboardAssignments.mockResolvedValue(assignmentData);
  mockedFetchDashboardGrades.mockResolvedValue(gradeData);
});

describe('StudentDashboardPage', () => {
  it('shows loading states while independent dashboard requests are pending', () => {
    mockedFetchAllCourses.mockReturnValue(new Promise(vi.fn()));
    mockedFetchDashboardCourses.mockReturnValue(new Promise(vi.fn()));
    mockedFetchDashboardAssignments.mockReturnValue(new Promise(vi.fn()));
    mockedFetchDashboardGrades.mockReturnValue(new Promise(vi.fn()));
    const { queryClient, unmount } = renderDashboard();

    expect(screen.getByRole('status', { name: 'Loading your dashboard courses' })).toBeVisible();
    expect(screen.getByText('Loading assignment summary…')).toBeVisible();
    expect(screen.getByText('Loading recent grades…')).toBeVisible();
    unmount();
    queryClient.clear();
  });

  it('renders server progress, bounded-list counts, recent grades, and existing navigation targets', async () => {
    const user = userEvent.setup();
    const { container, queryClient, unmount } = renderDashboard();

    expect(await screen.findByText('2 / 5 released lessons completed')).toBeVisible();
    expect(screen.getByText('5 of 8 released lessons completed')).toBeVisible();
    expect(screen.getByRole('progressbar', { name: 'Released lesson progress' })).toHaveAttribute(
      'aria-valuenow',
      '63',
    );
    const courseProgressBars = screen.getAllByRole('progressbar', {
      name: 'Robotics released lesson progress',
    });
    expect(courseProgressBars).toHaveLength(2);
    expect(courseProgressBars.every((bar) => bar.getAttribute('aria-valuenow') === '40')).toBe(
      true,
    );
    expect(courseProgressBars.some((bar) => bar.querySelector('span')?.style.width === '40%')).toBe(
      true,
    );
    expect(screen.getByText('Total unsubmitted assignments across your courses.')).toBeVisible();
    expect(screen.getByText('14 unsubmitted assignments')).toBeVisible();
    expect(
      screen.getByText(/Showing 10 of 14 total; the dashboard list is limited to 10 items/),
    ).toBeVisible();
    expect(screen.getByText('Returned overdue')).toBeVisible();
    expect(screen.getByText('Returned due soon')).toBeVisible();
    expect(screen.getByText('Returned pending')).toBeVisible();
    expect(screen.getByText('Returned overdue').parentElement?.textContent).toContain('2');
    expect(screen.getByText('Returned due soon').parentElement?.textContent).toContain('3');
    expect(screen.getByText('Returned pending').parentElement?.textContent).toContain('5');
    const assignmentStatusChart = screen.getByRole('img', {
      name: 'Status mix among 10 returned assignments: 2 overdue, 3 due soon, 5 pending',
    });
    expect(
      Array.from(assignmentStatusChart.children).map(
        (segment) => (segment as HTMLElement).style.flexGrow,
      ),
    ).toEqual(['2', '3', '5']);
    expect(document.body.textContent.replace(/\s+/g, ' ')).toContain(
      'Average of these 5 recent grades: 81.8%',
    );
    expect(screen.getByText('81.8%')).toBeVisible();
    const recentGradesChart = screen.getByRole('img', {
      name: /Recent grade chart: Reviewed task 1, 85 percent; Reviewed task 2, 100 percent/,
    });
    expect(
      Array.from(recentGradesChart.querySelectorAll('span[style*="height"]')).map(
        (bar) => (bar as HTMLElement).style.height,
      ),
    ).toEqual(['85%', '100%', '54%', '78%', '92%']);
    expect(recentGradesChart.querySelector('span[title="Reviewed task 1"]')).toHaveClass(
      'truncate',
    );
    expect(screen.getByText('85%+', { exact: true })).toBeVisible();
    expect(screen.getByText('60–84%', { exact: true })).toBeVisible();
    expect(screen.getByText('Below 60%', { exact: true })).toBeVisible();
    expect(screen.queryByText('Bar numbers match the recent-grade details below.')).toBeNull();
    expect(screen.queryByText(/this week/i)).not.toBeInTheDocument();

    const continueLink = screen.getByRole('link', {
      name: 'Continue learning in Robotics, 40% of released lessons complete',
    });
    const hero = container.querySelector('section.bg-brand-teal');
    const heroImage = hero?.querySelector('img[alt=""]');
    expect(hero?.className).toContain('overflow-visible');
    expect(heroImage?.className).toContain('lg:top-[-2rem]');
    expect(heroImage?.className).toContain('lg:h-60');
    expect(continueLink).toHaveAttribute(
      'href',
      PATHS.student.lesson(activeCourse.deliveryId, nextLesson.lessonId),
    );
    expect(screen.getByRole('link', { name: 'See all courses' })).toHaveAttribute(
      'href',
      PATHS.student.courses,
    );
    expect(screen.getByRole('link', { name: /Open Circuit task 1, Overdue, due/ })).toHaveAttribute(
      'href',
      PATHS.student.assignment(activeCourse.deliveryId, assignment(1, 'OVERDUE').assignmentId),
    );
    expect(screen.getByRole('link', { name: 'View all assignments' })).toHaveAttribute(
      'href',
      PATHS.student.assignments,
    );
    expect(screen.getByRole('link', { name: 'View all grades' })).toHaveAttribute(
      'href',
      PATHS.student.grades,
    );
    expect(screen.getByRole('link', { name: 'Check assignments' }).className).toContain(
      'bg-brand-coral',
    );
    expect(screen.getByRole('link', { name: 'View grades' }).className).toContain(
      'bg-brand-accent',
    );
    expect(screen.getByText('Build and test simple circuits.')).toBeVisible();
    expect(screen.getByText('Section A · 2026-27')).toBeVisible();

    await user.tab();
    expect(document.activeElement).toBe(continueLink);
    expect(continueLink.className).toContain('focus-visible:ring-4');
    const courseCardLink = screen.getByRole('link', { name: 'Continue learning in Robotics' });
    expect(courseCardLink.className).toContain('min-w-0');
    expect(courseCardLink.querySelector('div')?.className).toContain('bg-brand-coral');
    expect(screen.getByText('Up next')).toBeVisible();
    expect(courseCardLink.parentElement?.className).toContain('sm:grid-cols-2');
    expect(courseCardLink.parentElement?.className).toContain('xl:grid-cols-3');
    unmount();
    queryClient.clear();
  });

  it('shows accurate empty and all-clear states when APIs return zero records', async () => {
    mockedFetchAllCourses.mockResolvedValue([]);
    mockedFetchDashboardCourses.mockResolvedValue([]);
    mockedFetchDashboardAssignments.mockResolvedValue({ total: 0, items: [] });
    mockedFetchDashboardGrades.mockResolvedValue({ items: [] });
    const { queryClient, unmount } = renderDashboard();

    expect(await screen.findByText('No courses available')).toBeVisible();
    expect(screen.getByText('You’re all caught up')).toBeVisible();
    expect(screen.getByText(/No unsubmitted assignments/)).toBeVisible();
    expect(screen.getByText('No recent graded work is available.')).toBeVisible();
    expect(screen.getByText('No courses are available to measure progress.')).toBeVisible();
    expect(screen.queryByRole('progressbar', { name: 'Released lesson progress' })).toBeNull();
    unmount();
    queryClient.clear();
  });

  it.each([1, 2])('left-aligns a %i-grade chart and truncates long labels', async (gradeCount) => {
    mockedFetchDashboardGrades.mockResolvedValue({
      items: gradeData.items.slice(0, gradeCount),
    });
    const { queryClient, unmount } = renderDashboard();

    const chart = await screen.findByRole('img', {
      name: /Recent grade chart: Reviewed task 1/,
    });
    expect(chart).toHaveClass('ml-0', 'mr-auto');
    expect(chart.style.maxWidth).toBe(`${String(gradeCount * 104 + (gradeCount - 1) * 8)}px`);
    expect(chart.querySelectorAll('span[style*="height"]')).toHaveLength(gradeCount);
    expect(chart.querySelector('span[title="Reviewed task 1"]')).toHaveClass('truncate');
    expect(chart.querySelectorAll('span.grid.size-5')).toHaveLength(0);
    expect(screen.queryByText('Reviewed task 1', { selector: 'strong' })).toBeNull();

    unmount();
    queryClient.clear();
  });

  it('keeps course and grade content available when the assignments query fails, and retries only that section', async () => {
    const user = userEvent.setup();
    mockedFetchDashboardAssignments
      .mockRejectedValueOnce(new Error('Network unavailable'))
      .mockResolvedValueOnce({ total: 0, items: [] });
    const { queryClient, unmount } = renderDashboard();

    expect(await screen.findByText(/We couldn't load your assignment summary/)).toBeVisible();
    expect(screen.getByRole('img', { name: /Recent grade chart: Reviewed task 1/ })).toBeVisible();
    expect(screen.getByText('Build and test simple circuits.')).toBeVisible();

    const assignmentsSection = screen
      .getByRole('heading', { name: 'Assignments to do' })
      .closest('section');
    if (!assignmentsSection) throw new Error('Assignments overview section was not rendered.');
    await user.click(within(assignmentsSection).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/No unsubmitted assignments/)).toBeVisible();
    expect(mockedFetchDashboardAssignments).toHaveBeenCalledTimes(2);
    expect(mockedFetchDashboardCourses).toHaveBeenCalledOnce();
    expect(mockedFetchDashboardGrades).toHaveBeenCalledOnce();
    unmount();
    queryClient.clear();
  });

  it('does not offer retry for forbidden access', async () => {
    mockedFetchDashboardAssignments.mockRejectedValue(
      new ApiError(403, 'Forbidden', { code: 'PERMISSION_REQUIRED' }),
    );
    const { queryClient, unmount } = renderDashboard();

    const forbiddenAlert = await screen.findByText(
      /your assignments is unavailable for this account/i,
    );
    expect(forbiddenAlert).toBeVisible();
    const assignmentsSection = screen
      .getByRole('heading', { name: 'Assignments to do' })
      .closest('section');
    if (!assignmentsSection) throw new Error('Assignments overview section was not rendered.');
    expect(within(assignmentsSection).queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.getByText('Build and test simple circuits.')).toBeVisible();
    unmount();
    queryClient.clear();
  });

  it('links to sign-in for an expired session instead of offering a retry', async () => {
    mockedFetchDashboardGrades.mockRejectedValue(new ApiError(401, 'Unauthorized'));
    const { queryClient, unmount } = renderDashboard();

    const signInLinks = await screen.findAllByRole('link', { name: 'Sign in again' });
    expect(signInLinks[0]).toHaveAttribute('href', PATHS.login);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    unmount();
    queryClient.clear();
  });

  it('keeps dashboard courses visible when optional course details are unavailable', async () => {
    mockedFetchAllCourses.mockRejectedValue(new Error('Course details unavailable'));
    const { queryClient, unmount } = renderDashboard();

    expect(
      await screen.findByText(/We couldn't load course descriptions and academic year details/),
    ).toBeVisible();
    expect(screen.queryByText('Build and test simple circuits.')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue learning in Robotics' })).toHaveAttribute(
      'href',
      PATHS.student.course(activeCourse.deliveryId),
    );
    unmount();
    queryClient.clear();
  });
});
