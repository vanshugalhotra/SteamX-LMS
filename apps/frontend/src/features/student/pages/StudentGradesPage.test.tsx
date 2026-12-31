import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
  course: { id: 'course-1', title: 'Robotics', thumbnail: { key: 'robot' }, description: null },
  label: 'Grade 5 Blue',
  academicYear: '2026-27',
  totalLessons: 4,
  completedLessons: 2,
  subscriptionActive: true,
};

const creativeCoding: StudentLearningCourse = {
  ...robotics,
  deliveryId: '22222222-2222-2222-2222-222222222222',
  course: {
    id: 'course-2',
    title: 'Creative Coding',
    thumbnail: { key: 'robot' },
    description: null,
  },
  label: 'Grade 6 Green',
};

const inactiveCourse: StudentLearningCourse = {
  ...robotics,
  deliveryId: '33333333-3333-3333-3333-333333333333',
  course: { id: 'course-3', title: 'Digital Art', thumbnail: { key: 'robot' }, description: null },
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
  course: robotics.course,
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
  it('shows the grade, feedback and total average, and links work to its assignment', async () => {
    mockedAssignments.mockResolvedValue([gradedAssignment, submittedAssignment]);
    mockedGrades.mockResolvedValue(grades);
    renderPage();

    const summary = await screen.findByRole('region', { name: 'Robotics' });
    expect(within(summary).getByText('Q')).toBeInTheDocument();
    expect(within(summary).getByText('82%')).toBeInTheDocument();
    expect(within(summary).getByText('1 of 2 graded')).toBeInTheDocument();
    const row = within(screen.getByRole('row', { name: /Sensor quiz/ }));
    expect(row.getByRole('cell', { name: 'Z' })).toBeInTheDocument();
    expect(row.getByRole('cell', { name: '61%' })).toBeInTheDocument();
    expect(
      row.getByText(formatDate('2026-12-12T12:00:00.000Z'), { exact: false }),
    ).toBeInTheDocument();
    expect(row.getByText('Specific feedback from the teacher.')).toBeInTheDocument();
    const waiting = within(screen.getByRole('list', { name: 'Not graded yet' }));
    expect(waiting.getByRole('link', { name: 'Line follower reflection' })).toBeInTheDocument();
    const href = PATHS.student.assignment(robotics.deliveryId, gradedAssignment.id);
    for (const name of ['Sensor quiz', 'Improve and resubmit Sensor quiz']) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
    }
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
    mockedCourses.mockResolvedValue([robotics, inactiveCourse]);
    renderPage(`/?course=${inactiveCourse.deliveryId}`);
    expect(await screen.findByText(/Digital Art: access has ended/)).toBeInTheDocument();
    expect(mockedGrades).toHaveBeenCalledWith(robotics.deliveryId);
    expect(mockedGrades).not.toHaveBeenCalledWith(inactiveCourse.deliveryId);
  });
});
