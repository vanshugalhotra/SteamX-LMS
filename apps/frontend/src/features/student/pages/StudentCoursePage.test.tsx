import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import { fetchStudentDeliveryOutline, fetchStudentDeliveryProgress } from '../api/api';
import type { StudentLearningOutline, StudentLearningProgress } from '../model/types';
import { StudentCoursePage } from './StudentCoursePage';

vi.mock('../api/api', () => ({
  completeStudentLesson: vi.fn(),
  fetchStudentDeliveryOutline: vi.fn(),
  fetchStudentDeliveryProgress: vi.fn(),
  fetchStudentLessonAssetAccess: vi.fn(),
  fetchStudentLessonContent: vi.fn(),
}));

const mockedFetchOutline = vi.mocked(fetchStudentDeliveryOutline);
const mockedFetchProgress = vi.mocked(fetchStudentDeliveryProgress);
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
const progress: StudentLearningProgress = {
  deliveryId,
  totalLessons: 3,
  completedLessons: 1,
  modules: [
    {
      moduleId: 'module-1',
      title: 'Getting started',
      position: 1,
      totalLessons: 2,
      completedLessons: 1,
    },
    {
      moduleId: 'module-2',
      title: 'First build',
      position: 2,
      totalLessons: 1,
      completedLessons: 0,
    },
  ],
  assignments: { total: 0, pending: 0, submitted: 0, graded: 0 },
};

function deferred<T>() {
  let resolve: (value: T) => void = () => {
    throw new Error('Deferred promise resolver was not initialized.');
  };
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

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
  mockedFetchProgress.mockReset();
  mockedFetchOutline.mockResolvedValue(outline);
  mockedFetchProgress.mockResolvedValue(progress);
});

describe('StudentCoursePage', () => {
  it('shows the student outline grouped by module and marks completed lessons', async () => {
    const user = userEvent.setup();
    renderCourse();

    expect(await screen.findByRole('heading', { name: 'Robotics', level: 2 })).toBeInTheDocument();
    expect(screen.getByText('Robotics', { selector: '[aria-current="page"]' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Robotics progress' })).toHaveAttribute(
      'aria-valuenow',
      '33',
    );
    expect(screen.getByText('Getting started')).toBeInTheDocument();
    expect(screen.getByText('First build')).toBeInTheDocument();
    expect(screen.getByText('Meet your robot')).toBeInTheDocument();
    expect(screen.getByText('Safety basics')).toBeInTheDocument();
    expect(screen.getByText('Build a rover')).toBeInTheDocument();
    expect(screen.getByText('Complete')).toBeInTheDocument();
    expect(screen.getAllByText('Incomplete')).toHaveLength(2);
    expect(screen.getByRole('link', { name: /Meet your robot/ })).toHaveAttribute(
      'href',
      PATHS.student.lesson(deliveryId, 'lesson-1'),
    );
    expect(screen.getByText('Getting started').closest('details')).toHaveAttribute('open');
    expect(screen.getByText('First build').closest('details')).not.toHaveAttribute('open');
    await user.click(screen.getByText('First build'));
    expect(screen.getByText('First build').closest('details')).toHaveAttribute('open');
    expect(mockedFetchOutline).toHaveBeenCalledWith(deliveryId);
    expect(mockedFetchProgress).toHaveBeenCalledWith(deliveryId);
  });

  it('shows an empty state when progress confirms that no lessons are released', async () => {
    mockedFetchOutline.mockRejectedValue(new ApiError(404, 'Not found'));
    mockedFetchProgress.mockResolvedValue({
      ...progress,
      totalLessons: 0,
      completedLessons: 0,
      modules: [],
    });

    renderCourse();

    expect(await screen.findByText('No lessons released yet')).toBeInTheDocument();
    expect(screen.getByText(/Check back when your teacher releases/)).toBeInTheDocument();
  });

  it('keeps the loading section labelled while the course data is pending', async () => {
    const outlineRequest = deferred<StudentLearningOutline>();
    const progressRequest = deferred<StudentLearningProgress>();
    mockedFetchOutline.mockReturnValue(outlineRequest.promise);
    mockedFetchProgress.mockReturnValue(progressRequest.promise);

    renderCourse();

    const loadingStatus = screen.getByRole('status', { name: 'Loading course outline' });
    expect(loadingStatus).toHaveAttribute('id', 'student-course-loading');
    expect(loadingStatus.closest('section')).toHaveAttribute(
      'aria-labelledby',
      'student-course-loading',
    );

    outlineRequest.resolve(outline);
    progressRequest.resolve(progress);
    expect(await screen.findByRole('heading', { name: 'Robotics', level: 2 })).toBeInTheDocument();
  });

  it('keeps an outline lookup error retryable when progress could not be checked', async () => {
    mockedFetchOutline.mockRejectedValue(new ApiError(404, 'Not found'));
    mockedFetchProgress.mockRejectedValue(new ApiError(0, 'Network error'));

    renderCourse();

    expect(
      await screen.findByRole('heading', { name: 'Course outline unavailable' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText('No lessons released yet')).not.toBeInTheDocument();
  });

  it('explains expired access when the student-scoped APIs deny access', async () => {
    mockedFetchOutline.mockRejectedValue(new ApiError(403, 'Forbidden'));
    mockedFetchProgress.mockRejectedValue(new ApiError(403, 'Forbidden'));

    renderCourse();

    expect(
      await screen.findByRole('heading', { name: 'Course access unavailable' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/subscription is inactive or expired/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Courses' })).toHaveAttribute(
      'href',
      PATHS.student.courses,
    );
  });

  it('does not expose whether a delivery exists outside the student scope', async () => {
    mockedFetchOutline.mockRejectedValue(new ApiError(404, 'Not found'));
    mockedFetchProgress.mockRejectedValue(new ApiError(404, 'Not found'));

    renderCourse();

    expect(await screen.findByRole('heading', { name: 'Course unavailable' })).toBeInTheDocument();
    expect(screen.getByText('This course is not available to your account.')).toBeInTheDocument();
    expect(screen.queryByText('No lessons released yet')).not.toBeInTheDocument();
  });
});
