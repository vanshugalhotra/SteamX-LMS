import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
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
  fetchStudentCourses: vi.fn(),
  fetchStudentDeliveryOutline: vi.fn(),
  fetchStudentDeliveryProgress: vi.fn(),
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
  deliveryId: 'delivery-1',
  course: { id: 'course-1', title: 'Robotics', description: null },
  label: 'Grade 5 Blue',
  academicYear: '2026-27',
  totalLessons: 4,
  completedLessons: 2,
  subscriptionActive: true,
};

const creativeCoding: StudentLearningCourse = {
  ...robotics,
  deliveryId: 'delivery-2',
  course: { id: 'course-2', title: 'Creative Coding', description: null },
  label: 'Grade 6 Green',
};

const inactiveCourse: StudentLearningCourse = {
  ...robotics,
  deliveryId: 'delivery-inactive',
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
  canSubmit: false,
  submissionState: 'GRADED',
  submittedAt: '2026-12-09T12:00:00.000Z',
  isLate: false,
  grade: { percent: 61.5, level: 'Assignment level', letter: 'Z' },
};

const submittedAssignment: StudentAssignmentSummary = {
  ...gradedAssignment,
  id: 'assignment-submitted',
  title: 'Line follower reflection',
  moduleId: 'module-sensors',
  submissionState: 'SUBMITTED',
  submittedAt: '2026-12-11T12:00:00.000Z',
  grade: null,
};

const unsubmittedAssignment: StudentAssignmentSummary = {
  ...submittedAssignment,
  id: 'assignment-unsubmitted',
  title: 'Obstacle challenge',
  moduleId: 'module-unknown',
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
      lessons: [],
    },
  ],
};

const emptyGrades: StudentAssignmentGrades = { average: null, items: [] };

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <StudentGradesPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return {
    ...view,
    clear: () => {
      queryClient.clear();
    },
  };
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
  it('loads the selected delivery only and supports keyboard course search and switching', async () => {
    const user = userEvent.setup();
    const view = renderPage();
    expect(await screen.findByRole('combobox', { name: 'Search courses' })).toHaveValue('Robotics');
    expect(mockedGrades).toHaveBeenCalledWith(robotics.deliveryId);
    expect(mockedGrades).not.toHaveBeenCalledWith(creativeCoding.deliveryId);

    const selector = screen.getByRole('combobox', { name: 'Search courses' });
    await user.click(selector);
    expect(selector).toHaveAttribute('aria-expanded', 'true');
    await user.type(selector, 'Creative');
    await user.keyboard('{ArrowDown}{Enter}');

    expect(await screen.findByRole('combobox', { name: 'Search courses' })).toHaveValue(
      'Creative Coding',
    );
    await waitFor(() => {
      expect(mockedGrades).toHaveBeenCalledWith(creativeCoding.deliveryId);
      expect(mockedAssignments).toHaveBeenCalledWith(creativeCoding.deliveryId);
      expect(mockedOutline).toHaveBeenCalledWith(creativeCoding.deliveryId);
    });
    expect(mockedGrades.mock.calls.map(([deliveryId]) => deliveryId)).toEqual([
      robotics.deliveryId,
      creativeCoding.deliveryId,
    ]);
    view.unmount();
    view.clear();
  });

  it('shows the server average and grade fields without inventing score thresholds', async () => {
    mockedAssignments.mockResolvedValueOnce([gradedAssignment, submittedAssignment]);
    mockedGrades.mockResolvedValueOnce(grades);
    renderPage();

    expect(await screen.findAllByText('82.25%')).toHaveLength(2);
    expect(screen.getAllByText('Server average level')).toHaveLength(2);
    expect(screen.getByText('61.50%')).toBeInTheDocument();
    expect(screen.getByText('Returned item level')).toBeInTheDocument();
    expect(screen.getByText('Z', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText('Line follower reflection')).toBeInTheDocument();
    expect(screen.getByText('Submitted · awaiting grade')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Sensor quiz percentage' })).toHaveAttribute(
      'aria-valuenow',
      '61.5',
    );
    expect(screen.queryByText(/Weight|Range|Raw score/)).not.toBeInTheDocument();
  });

  it('groups by outline module, leaves unknown module names unspecified, and discloses feedback', async () => {
    const user = userEvent.setup();
    mockedAssignments.mockResolvedValue([gradedAssignment, unsubmittedAssignment]);
    mockedGrades.mockResolvedValue(grades);
    renderPage();

    expect(await screen.findByRole('button', { name: /Sensors/ })).toHaveTextContent(
      '1 of 1 graded',
    );
    expect(
      screen.getByRole('button', { name: /Module information unavailable/ }),
    ).toBeInTheDocument();
    const feedbackSummary = screen
      .getByText('Specific feedback from the teacher.')
      .closest('summary');
    if (!feedbackSummary) throw new Error('Feedback disclosure summary was not rendered');
    await user.click(feedbackSummary);
    expect(feedbackSummary.parentElement).toHaveAttribute('open');

    const moduleToggle = screen.getByRole('button', { name: /Sensors/ });
    moduleToggle.focus();
    await user.keyboard('{Enter}');
    expect(moduleToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Sensor quiz')).not.toBeInTheDocument();
    await user.keyboard(' ');
    expect(await screen.findByText('Sensor quiz')).toBeInTheDocument();
  });

  it('shows loading, no-enrollment, no-grade, and ungraded assignment states', async () => {
    mockedCourses.mockReturnValueOnce(new Promise(() => undefined));
    const pending = renderPage();
    expect(await screen.findByRole('status', { name: 'Loading courses' })).toBeInTheDocument();
    pending.unmount();
    pending.clear();

    mockedGrades.mockReturnValueOnce(new Promise(() => undefined));
    const pendingGrades = renderPage();
    expect(await screen.findByRole('status', { name: 'Loading grades' })).toBeInTheDocument();
    pendingGrades.unmount();
    pendingGrades.clear();
    mockedGrades.mockClear();

    mockedCourses.mockResolvedValueOnce([]);
    const none = renderPage();
    expect(await screen.findByText('No enrolled courses')).toBeInTheDocument();
    expect(mockedGrades).not.toHaveBeenCalled();
    none.unmount();
    none.clear();

    mockedAssignments.mockResolvedValueOnce([submittedAssignment, unsubmittedAssignment]);
    const ungraded = renderPage();
    expect(await screen.findByText('No grades yet', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText('Submitted · awaiting grade')).toBeInTheDocument();
    expect(screen.getByText('Not submitted')).toBeInTheDocument();
    expect(screen.getByText('0 graded')).toBeInTheDocument();
    ungraded.unmount();
    ungraded.clear();
  });

  it('keeps the selector available for an expired course and does not request its delivery', async () => {
    const user = userEvent.setup();
    mockedCourses.mockResolvedValue([robotics, inactiveCourse]);
    renderPage();
    const selector = await screen.findByRole('combobox', { name: 'Search courses' });
    expect(selector).toHaveValue('Robotics');
    await user.click(selector);
    await user.click(screen.getByRole('option', { name: /Digital Art/ }));

    expect(await screen.findByText(/Course access has expired/)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Search courses' })).toBeInTheDocument();
    expect(mockedGrades).not.toHaveBeenCalledWith(inactiveCourse.deliveryId);
  });

  it('handles unauthorized, forbidden, and missing delivery responses with recovery options', async () => {
    mockedGrades.mockRejectedValueOnce(new ApiError(401, 'Unauthorized'));
    const unauthorized = renderPage();
    expect(await screen.findByText(/Your session has ended/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', PATHS.login);
    unauthorized.unmount();
    unauthorized.clear();

    mockedGrades.mockRejectedValueOnce(new ApiError(403, 'Forbidden'));
    const forbidden = renderPage();
    expect(await screen.findByText(/Grade access is unavailable/)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Search courses' })).toBeInTheDocument();
    forbidden.unmount();
    forbidden.clear();

    mockedGrades.mockRejectedValueOnce(new ApiError(404, 'Missing'));
    const missing = renderPage();
    expect(await screen.findByText(/This delivery is no longer available/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    missing.unmount();
    missing.clear();
  });

  it('offers retry for transient grade errors', async () => {
    const user = userEvent.setup();
    mockedGrades.mockRejectedValueOnce(new ApiError(500, 'Server error'));
    const view = renderPage();

    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No assignments to show')).toBeInTheDocument();
    expect(mockedGrades).toHaveBeenCalledTimes(2);
    view.unmount();
    view.clear();
  });
});
