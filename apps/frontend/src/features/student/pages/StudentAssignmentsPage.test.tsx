import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import {
  fetchAllStudentAssignments,
  fetchAllStudentCourses,
  fetchStudentDeliveryOutline,
} from '../api/api';
import type {
  StudentAssignmentSummary,
  StudentLearningCourse,
  StudentLearningOutline,
} from '../model/types';
import { StudentAssignmentsPage } from './StudentAssignmentsPage';

vi.mock('../api/api', () => ({
  completeStudentLesson: vi.fn(),
  fetchStudentDeliveryOutline: vi.fn(),
  fetchStudentLessonAssetAccess: vi.fn(),
  fetchStudentLessonContent: vi.fn(),
  fetchAllStudentAssignments: vi.fn(),
  fetchAllStudentCourses: vi.fn(),
  fetchStudentAssignment: vi.fn(),
  submitStudentAssignment: vi.fn(),
  initializeStudentSubmissionUpload: vi.fn(),
}));
const mockedFetchAllCourses = vi.mocked(fetchAllStudentCourses);
const mockedFetchAllAssignments = vi.mocked(fetchAllStudentAssignments);
const mockedFetchOutline = vi.mocked(fetchStudentDeliveryOutline);

const course: StudentLearningCourse = {
  deliveryId: '11111111-1111-1111-1111-111111111111',
  course: { id: 'course-1', title: 'Robotics', description: null },
  label: 'Grade 5 Blue',
  academicYear: '2026-27',
  totalLessons: 4,
  completedLessons: 2,
  subscriptionActive: true,
};

const outline: StudentLearningOutline = {
  deliveryId: course.deliveryId,
  course: { id: 'course-1', title: 'Robotics' },
  modules: [
    {
      id: 'module-1',
      title: 'Sensors',
      position: 1,
      lessons: [{ id: 'lesson-1', title: 'Sensor basics', position: 1, completed: false }],
    },
  ],
};

const assignment: StudentAssignmentSummary = {
  id: '22222222-2222-2222-2222-222222222222',
  title: 'Sensors quiz',
  dueAt: '2026-12-12T17:00:00.000Z',
  // The API sets a module or a lesson, never both.
  moduleId: null,
  lessonId: 'lesson-1',
  allowResubmission: true,
  canSubmit: true,
  submissionState: 'NOT_SUBMITTED',
  submittedAt: null,
  isLate: true,
  grade: null,
};

const drones: StudentLearningCourse = {
  ...course,
  deliveryId: '33333333-3333-3333-3333-333333333333',
  course: { id: 'course-2', title: 'Drones', description: null },
};

const DAY = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

const work = (title: string, changes: Partial<StudentAssignmentSummary> = {}) => ({
  ...assignment,
  id: title,
  title,
  isLate: false,
  ...changes,
});

function renderList(entry = '/') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <QueryClientProvider client={queryClient}>
        <StudentAssignmentsPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const titles = () =>
  within(screen.getByRole('list', { name: 'Assignments' }))
    .getAllByRole('heading')
    .map((heading) => heading.textContent);

beforeEach(() => {
  mockedFetchAllCourses.mockReset().mockResolvedValue([course]);
  mockedFetchAllAssignments.mockReset().mockResolvedValue([assignment]);
  mockedFetchOutline.mockReset().mockResolvedValue(outline);
});

describe('Student assignments', () => {
  it('opens on work to do, with the module and lesson of each assignment', async () => {
    renderList();

    const link = await screen.findByRole('link', { name: 'Sensors quiz' });
    expect(link).toHaveAttribute('href', expect.stringContaining(assignment.id));
    expect(screen.getByText('Robotics · Grade 5 Blue')).toBeInTheDocument();
    expect(await screen.findByText('Sensors · Sensor basics')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /To do/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows the due date as a calendar page, red only for overdue work', async () => {
    mockedFetchAllAssignments.mockResolvedValue([
      work('Late sketch', { dueAt: '2026-12-10T12:00:00.000Z', isLate: true }),
      work('Next quiz', { dueAt: '2027-01-20T12:00:00.000Z' }),
    ]);
    renderList();

    expect(await screen.findByText('Dec')).toHaveClass('bg-danger');
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('Jan')).not.toHaveClass('bg-danger');
    expect(screen.getByText('20')).toBeInTheDocument();
  });

  it('sorts the work of all courses together', async () => {
    mockedFetchAllCourses.mockResolvedValue([course, drones]);
    mockedFetchAllAssignments.mockImplementation((deliveryId) =>
      Promise.resolve(
        deliveryId === course.deliveryId
          ? [work('Later', { dueAt: inDays(9) }), work('No date', { dueAt: null })]
          : [work('Urgent', { dueAt: inDays(1) })],
      ),
    );
    renderList();

    await screen.findByText('Urgent');
    expect(titles()).toEqual(['Urgent', 'Later', 'No date']);
  });

  it('counts a quiz with a hidden score as submitted, and filters without a new request', async () => {
    mockedFetchAllAssignments.mockResolvedValue([
      work('Hidden quiz', {
        submissionState: 'GRADED',
        submittedAt: inDays(-1),
        dueAt: inDays(5),
      }),
      work('Essay', {
        submissionState: 'GRADED',
        submittedAt: inDays(-2),
        grade: { percent: 85.13, letter: 'A-', level: '4-' },
      }),
    ]);
    const user = userEvent.setup();
    renderList();

    expect(await screen.findByText('All done!')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Submitted 1' }));
    expect(titles()).toEqual(['Hidden quiz']);
    expect(screen.getByText(/Score shows after/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Graded 1' }));
    expect(titles()).toEqual(['Essay']);
    expect(screen.getByText('A- · 85%')).toBeInTheDocument();
    expect(mockedFetchAllAssignments).toHaveBeenCalledTimes(1);
  });

  it('keeps the other courses when one fails, without counts that would be wrong', async () => {
    mockedFetchAllCourses.mockResolvedValue([course, drones]);
    let failing = true;
    mockedFetchAllAssignments.mockImplementation((deliveryId) => {
      if (deliveryId === course.deliveryId) return Promise.resolve([assignment]);
      return failing
        ? Promise.reject(new ApiError(500, 'Broken'))
        : Promise.resolve([work('Drone plan')]);
    });
    const user = userEvent.setup();
    renderList();

    expect(await screen.findByText(/Couldn't load Drones/)).toBeInTheDocument();
    expect(screen.getByText('Sensors quiz')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'To do' })).toBeInTheDocument();

    failing = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Drone plan')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'To do 2' })).toBeInTheDocument();
  });

  it('shows assignments when the outline fails', async () => {
    mockedFetchOutline.mockRejectedValue(new ApiError(500, 'Broken'));
    renderList();
    expect(await screen.findByText('Sensors quiz')).toBeInTheDocument();
  });

  it('restores the tab and course from the URL', async () => {
    mockedFetchAllCourses.mockResolvedValue([course, drones]);
    mockedFetchAllAssignments.mockImplementation((deliveryId) =>
      Promise.resolve([
        work(deliveryId === course.deliveryId ? 'Robot essay' : 'Drone essay', {
          submissionState: 'SUBMITTED',
          submittedAt: inDays(-1),
        }),
      ]),
    );
    renderList(`/?status=SUBMITTED&course=${drones.deliveryId}`);

    await screen.findByText('Drone essay');
    expect(titles()).toEqual(['Drone essay']);
    expect(screen.getByRole('combobox', { name: 'Course' })).toHaveValue(drones.deliveryId);
  });

  it('explains ended access and having no course, without tabs', async () => {
    mockedFetchAllCourses.mockResolvedValue([{ ...course, subscriptionActive: false }]);
    const ended = renderList();
    expect(await screen.findByText(/Access to this course has ended/)).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(mockedFetchAllAssignments).not.toHaveBeenCalled();
    ended.unmount();

    mockedFetchAllCourses.mockResolvedValue([]);
    renderList();
    expect(await screen.findByText("You're not in any course yet")).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('retries after the courses failed to load', async () => {
    mockedFetchAllCourses.mockRejectedValueOnce(new ApiError(500, 'Broken'));
    const user = userEvent.setup();
    renderList();
    await user.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Sensors quiz')).toBeInTheDocument();
  });
});
