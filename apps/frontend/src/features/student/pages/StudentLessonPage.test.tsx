import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import {
  fetchStudentDeliveryOutline,
  fetchStudentDeliveryProgress,
  fetchStudentLessonAssetAccess,
  fetchStudentLessonContent,
} from '../api/api';
import type {
  StudentLearningLessonAssetAccess,
  StudentLearningLessonContent,
  StudentLearningOutline,
  StudentLearningProgress,
} from '../model/types';
import { StudentLessonPage } from './StudentLessonPage';

vi.mock('../api/api', () => ({
  fetchStudentDeliveryOutline: vi.fn(),
  fetchStudentDeliveryProgress: vi.fn(),
  fetchStudentLessonAssetAccess: vi.fn(),
  fetchStudentLessonContent: vi.fn(),
}));

const mockedFetchOutline = vi.mocked(fetchStudentDeliveryOutline);
const mockedFetchProgress = vi.mocked(fetchStudentDeliveryProgress);
const mockedFetchAssetAccess = vi.mocked(fetchStudentLessonAssetAccess);
const mockedFetchContent = vi.mocked(fetchStudentLessonContent);
const deliveryId = 'delivery-1';
const lessonId = 'lesson-1';
const outline: StudentLearningOutline = {
  deliveryId,
  course: { id: 'course-1', title: 'Robotics' },
  modules: [
    {
      id: 'module-1',
      title: 'Getting started',
      position: 1,
      lessons: [
        { id: 'lesson-0', title: 'Introduction', position: 1, completed: false },
        { id: lessonId, title: 'Meet your robot', position: 2, completed: false },
        { id: 'lesson-2', title: 'Robot sensors', position: 3, completed: false },
      ],
    },
  ],
};
const progress: StudentLearningProgress = {
  deliveryId,
  totalLessons: 3,
  completedLessons: 0,
  modules: [
    {
      moduleId: 'module-1',
      title: 'Getting started',
      position: 1,
      totalLessons: 3,
      completedLessons: 0,
    },
  ],
  assignments: { total: 0, pending: 0, submitted: 0, graded: 0 },
};
const content: StudentLearningLessonContent = {
  lessonId,
  title: 'Meet your robot',
  blocks: [
    {
      id: 'block-1',
      type: 'RICH_TEXT',
      content: {
        doc: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Lesson body' }] }],
        },
      },
    },
  ],
  assets: [],
};
const assetAccess: StudentLearningLessonAssetAccess = {
  url: 'https://assets.example.test/robot.png',
  expiresAt: '2026-11-30T12:00:00.000Z',
  type: 'IMAGE',
  mimeType: 'image/png',
  viewer: {
    name: 'Student',
    steamxId: 'student-1',
    schoolName: 'Example School',
    issuedAt: '2026-11-30T11:00:00.000Z',
  },
};

function renderLesson() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[PATHS.student.lesson(deliveryId, lessonId)]}>
      <QueryClientProvider client={queryClient}>
        <Routes>
          <Route
            path={`${PATHS.student.courses}/:deliveryId/lessons/:lessonId`}
            element={<StudentLessonPage />}
          />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedFetchOutline.mockReset();
  mockedFetchProgress.mockReset();
  mockedFetchAssetAccess.mockReset();
  mockedFetchContent.mockReset();
  mockedFetchOutline.mockResolvedValue(outline);
  mockedFetchProgress.mockResolvedValue(progress);
  mockedFetchAssetAccess.mockResolvedValue(assetAccess);
  mockedFetchContent.mockResolvedValue(content);
});

describe('StudentLessonPage', () => {
  it('renders released lesson content with the shared lesson renderer', async () => {
    renderLesson();

    expect(await screen.findByRole('heading', { name: 'Meet your robot' })).toBeInTheDocument();
    expect(await screen.findByText('Lesson body')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Lesson preview' })).toBeInTheDocument();
    expect(mockedFetchContent).toHaveBeenCalledWith(deliveryId, lessonId);
    expect(screen.getByRole('link', { name: /Meet your robot/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Previous' })).toHaveAttribute(
      'href',
      PATHS.student.lesson(deliveryId, 'lesson-0'),
    );
    expect(screen.getByRole('link', { name: 'Next lesson' })).toHaveAttribute(
      'href',
      PATHS.student.lesson(deliveryId, 'lesson-2'),
    );
  });

  it('collapses and restores the course progress and outline panel', async () => {
    const user = userEvent.setup();
    renderLesson();

    await screen.findByRole('heading', { name: 'Meet your robot' });
    const outline = () => screen.queryByRole('complementary', { name: 'Robotics course outline' });
    expect(outline()).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Hide course content' }));
    expect(screen.getByRole('button', { name: 'Show course content' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(outline()).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show course content' }));
    expect(outline()).toBeInTheDocument();
  });

  it('loads media through the delivery- and lesson-scoped student asset endpoint', async () => {
    const assetId = 'asset-1';
    mockedFetchContent.mockResolvedValue({
      ...content,
      blocks: [
        {
          id: 'image-block',
          type: 'IMAGE',
          assetId,
          content: { alt: 'Robot diagram' },
        },
      ],
      assets: [{ id: assetId, type: 'IMAGE', title: 'Robot diagram', mimeType: 'image/png' }],
    });

    renderLesson();

    expect(await screen.findByRole('img', { name: 'Robot diagram' })).toHaveAttribute(
      'src',
      assetAccess.url,
    );
    expect(mockedFetchAssetAccess).toHaveBeenCalledWith(deliveryId, lessonId, assetId);
  });

  it('does not request content for a lesson outside the released student outline', async () => {
    mockedFetchOutline.mockResolvedValue({
      ...outline,
      modules: [
        {
          ...outline.modules[0],
          lessons: [{ id: 'released-lesson', title: 'Released', position: 1, completed: false }],
        },
      ],
    });

    renderLesson();

    expect(await screen.findByRole('heading', { name: 'Lesson unavailable' })).toBeInTheDocument();
    expect(screen.getByText('This lesson is not available to your account.')).toBeInTheDocument();
    expect(mockedFetchContent).not.toHaveBeenCalled();
  });

  it('shows an access-denied state when student learning APIs deny access', async () => {
    mockedFetchOutline.mockRejectedValue(new ApiError(403, 'Forbidden'));
    mockedFetchProgress.mockRejectedValue(new ApiError(403, 'Forbidden'));

    renderLesson();

    expect(
      await screen.findByRole('heading', { name: 'Course access unavailable' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/subscription is inactive or expired/)).toBeInTheDocument();
    expect(mockedFetchContent).not.toHaveBeenCalled();
  });

  it('does not request content when progress confirms access is denied', async () => {
    mockedFetchProgress.mockRejectedValue(new ApiError(403, 'Forbidden'));

    renderLesson();

    expect(
      await screen.findByRole('heading', { name: 'Course access unavailable' }),
    ).toBeInTheDocument();
    expect(mockedFetchContent).not.toHaveBeenCalled();
  });

  it('shows an unavailable state when released content is missing', async () => {
    mockedFetchContent.mockRejectedValue(new ApiError(404, 'Not found'));

    renderLesson();

    expect(
      await screen.findByText(/released lesson or its content is no longer available/),
    ).toBeInTheDocument();
    expect(mockedFetchContent).toHaveBeenCalledWith(deliveryId, lessonId);
  });

  it('shows an access-denied state when lesson content is forbidden', async () => {
    mockedFetchContent.mockRejectedValue(new ApiError(403, 'Forbidden'));

    renderLesson();

    expect(
      await screen.findByRole('heading', { name: 'Lesson access denied' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/access to this lesson is inactive or expired/)).toBeInTheDocument();
  });

  it('does not render a content response for a different lesson id', async () => {
    mockedFetchContent.mockResolvedValue({ ...content, lessonId: 'other-lesson' });

    renderLesson();

    expect(
      await screen.findByText('The lesson content did not match this lesson.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Lesson body')).not.toBeInTheDocument();
  });

  it('shows a retryable error when lesson content cannot be loaded', async () => {
    mockedFetchContent.mockRejectedValue(new ApiError(500, 'Server error'));

    renderLesson();

    expect(
      await screen.findByRole('heading', { name: "Lesson content couldn't be loaded" }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
