import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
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
import { StudentCoursePage } from './StudentCoursePage';

vi.mock('../api/api', () => ({
  fetchAllStudentAssignments: vi.fn(),
  fetchAllStudentCourses: vi.fn(),
  fetchStudentDeliveryOutline: vi.fn(),
}));

const mockedFetchOutline = vi.mocked(fetchStudentDeliveryOutline);
const mockedFetchCourses = vi.mocked(fetchAllStudentCourses);
const mockedFetchAssignments = vi.mocked(fetchAllStudentAssignments);
const deliveryId = 'delivery-1';
const outline: StudentLearningOutline = {
  deliveryId,
  course: { id: 'course-1', title: 'Robotics' },
  modules: [
    {
      id: 'module-1',
      title: 'Getting started',
      position: 1,
      lessons: [
        { id: 'lesson-1', title: 'Meet your robot', position: 1, completed: true },
        { id: 'lesson-2', title: 'Safety basics', position: 2, completed: false },
      ],
    },
    {
      id: 'module-2',
      title: 'First build',
      position: 2,
      lessons: [{ id: 'lesson-3', title: 'Build a rover', position: 1, completed: false }],
    },
  ],
};
const courseDetails: StudentLearningCourse = {
  deliveryId,
  course: { id: 'course-1', title: 'Robotics', description: 'Build and program robots.' },
  label: 'Grade 5 Blue',
  academicYear: '2026-27',
  totalLessons: 3,
  completedLessons: 1,
  subscriptionActive: true,
};
const assignment = (
  title: string,
  overrides: Partial<StudentAssignmentSummary> = {},
): StudentAssignmentSummary => ({
  id: `assignment-${title}`,
  title,
  dueAt: null,
  moduleId: null,
  lessonId: null,
  allowResubmission: false,
  canSubmit: true,
  submissionState: 'NOT_SUBMITTED',
  submittedAt: null,
  isLate: false,
  grade: null,
  ...overrides,
});

function renderCourse() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[PATHS.student.course(deliveryId)]}>
      <QueryClientProvider client={queryClient}>
        <Routes>
          <Route path={`${PATHS.student.courses}/:deliveryId`} element={<StudentCoursePage />} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedFetchOutline.mockReset();
  mockedFetchCourses.mockReset();
  mockedFetchAssignments.mockReset();
  mockedFetchOutline.mockResolvedValue(outline);
  mockedFetchCourses.mockResolvedValue([courseDetails]);
  mockedFetchAssignments.mockResolvedValue([]);
});

describe('StudentCoursePage', () => {
  it('shows the course details, its lessons by module and the next lesson', async () => {
    const user = userEvent.setup();
    renderCourse();

    expect(await screen.findByRole('heading', { name: 'Robotics', level: 1 })).toBeInTheDocument();
    expect(await screen.findByText('Grade 5 Blue · 2026-27')).toBeInTheDocument();
    expect(screen.getByText('Build and program robots.')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 lessons')).toBeInTheDocument();
    expect(screen.getByText('1 of 3 released lessons done')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue: Safety basics' })).toHaveAttribute(
      'href',
      PATHS.student.lesson(deliveryId, 'lesson-2'),
    );
    expect(screen.getByRole('link', { name: /Meet your robot/ })).toHaveAttribute(
      'href',
      PATHS.student.lesson(deliveryId, 'lesson-1'),
    );
    expect(screen.getByText('Getting started').closest('details')).toHaveAttribute('open');
    expect(screen.getByText('First build').closest('details')).not.toHaveAttribute('open');
    await user.click(screen.getByText('First build'));
    expect(screen.getByText('First build').closest('details')).toHaveAttribute('open');
  });

  it('gives a star per lesson and turns one gold for each lesson done', async () => {
    renderCourse();

    const bar = await screen.findByRole('progressbar', { name: 'Robotics progress' });
    expect(bar).toHaveAttribute('aria-valuenow', '33');
    expect(bar.querySelectorAll('[data-earned]')).toHaveLength(3);
    expect(bar.querySelectorAll('[data-earned="true"]')).toHaveLength(1);
  });

  it('gives a star per module when there are too many lessons', async () => {
    mockedFetchOutline.mockResolvedValue({
      ...outline,
      modules: ['a', 'b'].map((id, index) => ({
        id,
        title: `Module ${id}`,
        position: index + 1,
        lessons: Array.from({ length: 10 }, (_, item) => ({
          id: `${id}-${String(item)}`,
          title: `Lesson ${String(item)}`,
          position: item + 1,
          completed: index === 0,
        })),
      })),
    });
    renderCourse();

    const bar = await screen.findByRole('progressbar', { name: 'Robotics progress' });
    expect(bar.querySelectorAll('[data-earned]')).toHaveLength(2);
    expect(bar.querySelectorAll('[data-earned="true"]')).toHaveLength(1);
  });

  it('says that more lessons may come when all are done', async () => {
    mockedFetchOutline.mockResolvedValue({
      ...outline,
      modules: outline.modules.map((module) => ({
        ...module,
        lessons: module.lessons.map((lesson) => ({ ...lesson, completed: true })),
      })),
    });
    renderCourse();

    expect(
      await screen.findByText('All released lessons done. Your teacher may release more.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^(Start|Continue):/ })).not.toBeInTheDocument();
  });

  it('keeps the course title when no lessons are released', async () => {
    mockedFetchOutline.mockResolvedValue({ ...outline, modules: [] });
    renderCourse();

    expect(await screen.findByRole('heading', { name: 'Robotics', level: 1 })).toBeInTheDocument();
    expect(screen.getByText("Your teacher hasn't released any lessons yet.")).toBeInTheDocument();
  });

  it('lists work to do first and folds away finished work', async () => {
    mockedFetchAssignments.mockResolvedValue([
      assignment('Old quiz', { submissionState: 'GRADED' }),
      assignment('Sensor report', { lessonId: 'lesson-2' }),
    ]);
    renderCourse();

    const toDo = await screen.findByRole('link', { name: /Sensor report/ });
    expect(toDo).toHaveAttribute(
      'href',
      PATHS.student.assignment(deliveryId, 'assignment-Sensor report'),
    );
    expect(toDo).toHaveTextContent('Safety basics · No due date');
    expect(toDo.closest('details')).toBeNull();
    expect(screen.getByText('1 submitted or graded').closest('details')).toContainElement(
      screen.getByText('Old quiz'),
    );
  });

  it('still shows the lessons when assignments fail to load', async () => {
    mockedFetchAssignments.mockRejectedValue(new ApiError(500, 'Server error'));
    renderCourse();

    expect(await screen.findByText(/We couldn't load your assignments/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Meet your robot/ })).toBeInTheDocument();
  });

  it('names the course and offers no retry once access has ended', async () => {
    mockedFetchOutline.mockRejectedValue(new ApiError(403, 'Forbidden'));
    renderCourse();

    expect(await screen.findByRole('heading', { name: 'Robotics' })).toBeInTheDocument();
    expect(screen.getByText(/Access to this course has ended/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to courses' })).toHaveAttribute(
      'href',
      PATHS.student.courses,
    );
  });

  it.each([400, 404])(
    'does not reveal whether a course outside the student scope exists (%i)',
    async (status) => {
      mockedFetchOutline.mockRejectedValue(new ApiError(status, 'Not found'));
      renderCourse();

      expect(
        await screen.findByRole('heading', { name: "We can't find this course" }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    },
  );

  it('retries after a network error', async () => {
    const user = userEvent.setup();
    mockedFetchOutline.mockRejectedValueOnce(new ApiError(0, 'Network error'));
    renderCourse();

    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Robotics', level: 1 })).toBeInTheDocument();
  });
});
