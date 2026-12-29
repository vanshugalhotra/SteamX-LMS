import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { formatDate } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import {
  fetchAllStudentAssignments,
  fetchAllStudentCourses,
  fetchStudentAssignmentGrades,
  fetchStudentDeliveryOutline,
} from '../api/api';
import type {
  StudentAssignmentGrades,
  StudentAssignmentSummary,
  StudentLearningCourse,
  StudentLearningOutline,
} from '../model/types';
import { StudentGradesPage } from './StudentGradesPage';

vi.mock('../api/api', () => ({
  completeStudentLesson: vi.fn(),
  fetchStudentDeliveryOutline: vi.fn(),
  fetchStudentLessonAssetAccess: vi.fn(),
  fetchStudentLessonContent: vi.fn(),
  fetchAllStudentAssignments: vi.fn(),
  fetchAllStudentCourses: vi.fn(),
  fetchStudentAssignment: vi.fn(),
  fetchStudentAssignmentGrades: vi.fn(),
  submitStudentAssignment: vi.fn(),
}));

const mockedCourses = vi.mocked(fetchAllStudentCourses);
const mockedAssignments = vi.mocked(fetchAllStudentAssignments);
const mockedGrades = vi.mocked(fetchStudentAssignmentGrades);
const mockedOutline = vi.mocked(fetchStudentDeliveryOutline);

const robotics: StudentLearningCourse = {
  deliveryId: '11111111-1111-1111-1111-111111111111',
  course: { id: 'course-1', title: 'Robotics', description: null },
  label: 'Grade 5 Blue',
  academicYear: '2026-27',
  totalLessons: 4,
  completedLessons: 2,
  subscriptionActive: true,
};

const creativeCoding: StudentLearningCourse = {
  ...robotics,
  deliveryId: '22222222-2222-2222-2222-222222222222',
  course: { id: 'course-2', title: 'Creative Coding', description: null },
  label: 'Grade 6 Green',
};

const inactiveCourse: StudentLearningCourse = {
  ...robotics,
  deliveryId: '33333333-3333-3333-3333-333333333333',
  course: { id: 'course-3', title: 'Digital Art', description: null },
  subscriptionActive: false,
};

const gradedAssignment: StudentAssignmentSummary = {
  id: 'assignment-graded',
  title: 'Sensor quiz',
  dueAt: '2026-12-10T12:00:00.000Z',
  moduleId: 'module-sensors',
  lessonId: null,
  allowResubmission: true,
  canSubmit: true,
  submissionState: 'GRADED',
  submittedAt: '2026-12-09T12:00:00.000Z',
  isLate: false,
  grade: { percent: 61.5, level: 'Assignment level', letter: 'Z' },
};

const submittedAssignment: StudentAssignmentSummary = {
  ...gradedAssignment,
  id: 'assignment-submitted',
  title: 'Line follower reflection',
  moduleId: null,
  lessonId: 'lesson-1',
  submissionState: 'SUBMITTED',
  submittedAt: '2026-12-11T12:00:00.000Z',
  grade: null,
};

const unsubmittedAssignment: StudentAssignmentSummary = {
  ...submittedAssignment,
  id: 'assignment-unsubmitted',
  title: 'Obstacle challenge',
  moduleId: null,
  lessonId: null,
  dueAt: null,
  submissionState: 'NOT_SUBMITTED',
  submittedAt: null,
  grade: null,
};

const grades: StudentAssignmentGrades = {
  average: {
    percent: 82.25,
    level: 'Server average level',
    letter: 'Q',
    gradedCount: 1,
  },
  items: [
    {
      assignmentId: gradedAssignment.id,
      title: gradedAssignment.title,
      dueAt: gradedAssignment.dueAt,
      moduleId: gradedAssignment.moduleId,
      lessonId: null,
      submittedAt: '2026-12-09T12:00:00.000Z',
      isLate: false,
      grade: {
        percent: 61.5,
        level: 'Returned item level',
        letter: 'Z',
        rubricLevels: ['3'],
        feedback: 'Specific feedback from the teacher.',
        gradedAt: '2026-12-12T12:00:00.000Z',
      },
    },
  ],
};

const outline: StudentLearningOutline = {
  deliveryId: robotics.deliveryId,
  course: { id: robotics.course.id, title: robotics.course.title },
  modules: [
    {
      id: 'module-sensors',
      title: 'Sensors',
      position: 1,
      lessons: [{ id: 'lesson-1', title: 'Sensor basics', position: 1, completed: false }],
    },
  ],
};

const emptyGrades: StudentAssignmentGrades = { average: null, items: [] };

function renderPage(entry = '/') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <QueryClientProvider client={queryClient}>
        <StudentGradesPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedCourses.mockReset();
  mockedAssignments.mockReset();
  mockedGrades.mockReset();
  mockedOutline.mockReset();
  mockedCourses.mockResolvedValue([robotics, creativeCoding]);
  mockedAssignments.mockResolvedValue([]);
  mockedGrades.mockResolvedValue(emptyGrades);
  mockedOutline.mockImplementation((deliveryId) => Promise.resolve({ ...outline, deliveryId }));
});

describe('Student grades page', () => {
  it('loads the chosen course only, and switches with the dropdown', async () => {
    const user = userEvent.setup();
    renderPage();
    const select = await screen.findByRole('combobox', { name: 'Course' });
    expect(select).toHaveValue(robotics.deliveryId);
    expect(mockedGrades.mock.calls).toEqual([[robotics.deliveryId]]);

    await user.selectOptions(select, creativeCoding.deliveryId);
    expect(mockedGrades.mock.calls).toEqual([[robotics.deliveryId], [creativeCoding.deliveryId]]);
  });

  it('restores the course from the URL and hides the dropdown with one course', async () => {
    const view = renderPage(`/?course=${creativeCoding.deliveryId}`);
    expect(await screen.findByRole('combobox', { name: 'Course' })).toHaveValue(
      creativeCoding.deliveryId,
    );
    view.unmount();

    mockedCourses.mockResolvedValue([robotics]);
    renderPage();
    expect(await screen.findByText('No assignments in this course yet')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('shows the grade, feedback and total average, and links work to its assignment', async () => {
    mockedAssignments.mockResolvedValue([gradedAssignment, submittedAssignment]);
    mockedGrades.mockResolvedValue(grades);
    renderPage();

    const total = await screen.findByRole('row', { name: /Total average/ });
    expect(within(total).getByRole('cell', { name: 'Q' })).toBeInTheDocument();
    expect(within(total).getByRole('cell', { name: '82%' })).toBeInTheDocument();
    expect(within(total).getByText('1 of 2 graded')).toBeInTheDocument();
    const row = screen.getByRole('row', { name: /Sensor quiz/ });
    expect(within(row).getByRole('cell', { name: 'Z' })).toBeInTheDocument();
    expect(within(row).getByRole('cell', { name: '61%' })).toBeInTheDocument();
    expect(within(row).getByText(formatDate('2026-12-12T12:00:00.000Z'))).toBeInTheDocument();
    expect(screen.getByText('Specific feedback from the teacher.')).toBeInTheDocument();
    const href = PATHS.student.assignment(robotics.deliveryId, gradedAssignment.id);
    for (const name of ['Sensor quiz', 'Improve and resubmit Sensor quiz']) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
    }
  });

  it('lists work without a grade, with its module and status', async () => {
    mockedCourses.mockResolvedValue([robotics]);
    mockedAssignments.mockResolvedValue([unsubmittedAssignment, submittedAssignment]);
    renderPage();

    const submitted = await screen.findByRole('row', { name: /Line follower reflection/ });
    expect(within(submitted).getByText('Sensors')).toBeInTheDocument();
    expect(
      within(submitted).getByText(`Submitted ${formatDate('2026-12-11T12:00:00.000Z')}`, {
        exact: false,
      }),
    ).toBeInTheDocument();
    const toDo = screen.getByRole('row', { name: /Obstacle challenge/ });
    expect(within(toDo).getByText('To do')).toBeInTheDocument();
    expect(within(toDo).getByText('No due date')).toBeInTheDocument();
    expect(screen.getByText('No grades yet')).toBeInTheDocument();
  });

  it('does not count a hidden quiz score as graded', async () => {
    mockedAssignments.mockResolvedValue([
      { ...gradedAssignment, dueAt: '2099-12-10T12:00:00.000Z', grade: null },
    ]);
    renderPage();
    expect(
      await screen.findByText(`Score shows after ${formatDate('2099-12-10T12:00:00.000Z')}`, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('No grades yet')).toBeInTheDocument();
  });

  it('explains ended access without asking for its grades', async () => {
    const user = userEvent.setup();
    mockedCourses.mockResolvedValue([robotics, inactiveCourse]);
    renderPage();
    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Course' }),
      inactiveCourse.deliveryId,
    );
    expect(await screen.findByText(/Access to this course has ended/)).toBeInTheDocument();
    expect(mockedGrades).not.toHaveBeenCalledWith(inactiveCourse.deliveryId);
  });

  it('shows loading and no-course states', async () => {
    mockedCourses.mockReturnValueOnce(new Promise(() => undefined));
    const pending = renderPage();
    expect(await screen.findByRole('status', { name: 'Loading courses' })).toBeInTheDocument();
    pending.unmount();

    mockedCourses.mockResolvedValueOnce([]);
    renderPage();
    expect(await screen.findByText("You're not in any course yet")).toBeInTheDocument();
    expect(mockedGrades).not.toHaveBeenCalled();
  });

  it('handles an ended session, lost access and a server error', async () => {
    mockedGrades.mockRejectedValueOnce(new ApiError(401, 'Unauthorized'));
    const unauthorized = renderPage();
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      PATHS.login,
    );
    unauthorized.unmount();

    mockedGrades.mockRejectedValueOnce(new ApiError(403, 'Forbidden'));
    const forbidden = renderPage();
    expect(await screen.findByText(/Access to this course has ended/)).toBeInTheDocument();
    forbidden.unmount();

    mockedGrades.mockRejectedValueOnce(new ApiError(500, 'Server error'));
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No assignments in this course yet')).toBeInTheDocument();
  });

  it('shows every grade of a long list, the latest first and the total last', async () => {
    const many = Array.from({ length: 12 }, (_, index) => ({
      ...gradedAssignment,
      id: `work-${String(index)}`,
      title: `Work ${String(index)}`,
    }));
    mockedAssignments.mockResolvedValue([unsubmittedAssignment, ...many]);
    mockedGrades.mockResolvedValue({
      ...grades,
      items: many.map(({ id, title }, index) => ({
        ...grades.items[0],
        assignmentId: id,
        title,
        grade: {
          ...grades.items[0].grade,
          gradedAt: new Date(Date.UTC(2026, 10, index + 1)).toISOString(),
        },
      })),
    });
    renderPage();

    await screen.findByRole('table', { name: 'Robotics' });
    const names = screen.getAllByRole('rowheader').map((header) => header.textContent);
    expect(names).toHaveLength(14);
    expect(names[0]).toContain('Work 11');
    expect(names[11]).toContain('Work 0');
    expect(names[12]).toContain('Obstacle challenge');
    expect(names[13]).toBe('Total average');
  });
});
