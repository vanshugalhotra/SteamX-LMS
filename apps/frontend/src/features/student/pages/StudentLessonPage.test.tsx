import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import {
  completeStudentLesson,
  fetchAllStudentAssignments,
  fetchAllStudentCourses,
  fetchStudentDeliveryOutline,
} from '../api/api';
import {
  fetchStudentLessonAssetAccess,
  fetchStudentLessonContent,
} from '@/features/lesson-content/api';
import type { StudentLearningLessonCompletion, StudentLearningOutline } from '../model/types';
import type {
  StudentLearningLessonAssetAccess,
  StudentLearningLessonContent,
} from '@/features/lesson-content/types';
import { StudentLessonPage } from './StudentLessonPage';

vi.mock('@/features/lesson-content/api', () => ({
  fetchStudentLessonAssetAccess: vi.fn(),
  fetchStudentLessonContent: vi.fn(),
}));
vi.mock('../api/api', () => ({
  completeStudentLesson: vi.fn(),
  fetchStudentDeliveryOutline: vi.fn(),
  fetchAllStudentAssignments: vi.fn(),
  fetchAllStudentCourses: vi.fn(),
}));

const mockedFetchOutline = vi.mocked(fetchStudentDeliveryOutline);
const mockedFetchAssignments = vi.mocked(fetchAllStudentAssignments);
const mockedFetchCourses = vi.mocked(fetchAllStudentCourses);
const mockedFetchAssetAccess = vi.mocked(fetchStudentLessonAssetAccess);
const mockedFetchContent = vi.mocked(fetchStudentLessonContent);
const mockedCompleteLesson = vi.mocked(completeStudentLesson);
const deliveryId = 'delivery-1';
const lessonId = 'lesson-1';
const outline: StudentLearningOutline = {
  deliveryId,
  course: { id: 'course-1', title: 'Robotics', thumbnail: { key: 'robot' } },
  modules: [
    {
      id: 'module-1',
      title: 'Getting started',
      position: 1,
      lessons: [
        { id: 'lesson-0', title: 'Introduction', position: 1, completed: false },
        { id: lessonId, title: 'Meet your robot', position: 2, completed: false },
      ],
    },
    {
      id: 'module-2',
      title: 'Sensing the world',
      position: 4,
      lessons: [{ id: 'lesson-2', title: 'Robot sensors', position: 5, completed: false }],
    },
  ],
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
const completion: StudentLearningLessonCompletion = {
  lessonId,
  completed: true,
  completedAt: '2026-12-01T10:00:00.000Z',
};

function outlineWith(completedIds: string[]): StudentLearningOutline {
  return {
    ...outline,
    modules: outline.modules.map((module) => ({
      ...module,
      lessons: module.lessons.map((lesson) => ({
        ...lesson,
        completed: completedIds.includes(lesson.id),
      })),
    })),
  };
}

function renderLesson(openLessonId = lessonId) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[PATHS.student.lesson(deliveryId, openLessonId)]}>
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

afterEach(() => {
  vi.unstubAllGlobals();
});

beforeEach(() => {
  mockedFetchOutline.mockReset();
  mockedFetchAssignments.mockReset();
  mockedFetchCourses.mockReset();
  mockedFetchAssetAccess.mockReset();
  mockedFetchContent.mockReset();
  mockedCompleteLesson.mockReset();
  mockedFetchOutline.mockResolvedValue(outline);
  mockedFetchAssignments.mockResolvedValue([]);
  mockedFetchCourses.mockResolvedValue([]);
  mockedFetchAssetAccess.mockResolvedValue(assetAccess);
  mockedFetchContent.mockImplementation((_deliveryId, id) =>
    Promise.resolve({ ...content, lessonId: id }),
  );
  mockedCompleteLesson.mockResolvedValue(completion);
});

describe('StudentLessonPage', () => {
  it('names the tab after the lesson and its course', async () => {
    renderLesson();

    await waitFor(() => {
      expect(document.title).toBe('Meet your robot · Robotics · STEAMX LMS');
    });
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

  it('completes a lesson and opens the next one, in its own module', async () => {
    const user = userEvent.setup();
    mockedFetchOutline.mockResolvedValueOnce(outline).mockResolvedValue(outlineWith([lessonId]));
    renderLesson();

    await user.click(await screen.findByRole('button', { name: 'Complete and continue' }));

    expect(mockedCompleteLesson).toHaveBeenCalledWith(deliveryId, lessonId);
    expect(await screen.findByRole('heading', { name: 'Robot sensors' })).toBeInTheDocument();
    expect(screen.getByText('1 of 3 released lessons done')).toBeInTheDocument();
    expect(screen.getByText('Sensing the world').closest('details')).toHaveAttribute('open');
    expect(screen.getByText('Getting started').closest('details')).toHaveAttribute('open');
  });

  it('stays on the lesson when saving fails, and the same button tries again', async () => {
    const user = userEvent.setup();
    mockedCompleteLesson.mockRejectedValueOnce(new ApiError(0, 'Network error'));
    renderLesson();

    await user.click(await screen.findByRole('button', { name: 'Complete and continue' }));
    expect(await screen.findByText(/We couldn't save this/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Meet your robot' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Complete and continue' }));
    expect(await screen.findByRole('heading', { name: 'Robot sensors' })).toBeInTheDocument();
  });

  it('does not move a student who opened another lesson while saving', async () => {
    const user = userEvent.setup();
    let finishSaving: (value: StudentLearningLessonCompletion) => void = vi.fn();
    mockedCompleteLesson.mockReturnValue(
      new Promise((resolve) => {
        finishSaving = resolve;
      }),
    );
    renderLesson();

    await user.click(await screen.findByRole('button', { name: 'Complete and continue' }));
    await user.click(screen.getByRole('link', { name: /^Previous/ }));
    await screen.findByRole('heading', { name: 'Introduction' });
    finishSaving(completion);

    await waitFor(() => {
      expect(mockedFetchOutline).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByRole('heading', { name: 'Introduction' })).toBeInTheDocument();
  });

  it('shows that the lesson was hidden when saving finds it gone', async () => {
    const user = userEvent.setup();
    mockedCompleteLesson.mockRejectedValue(new ApiError(404, 'Not found'));
    mockedFetchOutline.mockResolvedValueOnce(outline).mockResolvedValue({
      ...outline,
      modules: outline.modules.slice(1),
    });
    renderLesson();

    await user.click(await screen.findByRole('button', { name: 'Complete and continue' }));

    expect(await screen.findByRole('heading', { name: 'Lesson unavailable' })).toBeInTheDocument();
    expect(screen.getByText(/Your teacher may have hidden it/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to course' })).toBeInTheDocument();
  });

  it('explains ended access when saving is refused', async () => {
    const user = userEvent.setup();
    mockedCompleteLesson.mockRejectedValue(new ApiError(403, 'Forbidden'));
    mockedFetchOutline
      .mockResolvedValueOnce(outline)
      .mockRejectedValue(new ApiError(403, 'Forbidden'));
    renderLesson();

    await user.click(await screen.findByRole('button', { name: 'Complete and continue' }));

    expect(await screen.findByRole('link', { name: 'Back to courses' })).toBeInTheDocument();
    expect(screen.getByText(/Access to this course has ended/)).toBeInTheDocument();
  });

  it('does not request content for a lesson outside the released student outline', async () => {
    renderLesson('unreleased-lesson');

    expect(await screen.findByRole('heading', { name: 'Lesson unavailable' })).toBeInTheDocument();
    expect(mockedFetchContent).not.toHaveBeenCalled();
  });

  it('does not request content when the course denies access', async () => {
    mockedFetchOutline.mockRejectedValue(new ApiError(403, 'Forbidden'));
    renderLesson();

    expect(await screen.findByText(/Access to this course has ended/)).toBeInTheDocument();
    expect(mockedFetchContent).not.toHaveBeenCalled();
  });

  it('explains ended access when the content is refused', async () => {
    mockedFetchContent.mockRejectedValue(new ApiError(403, 'Forbidden'));
    renderLesson();

    expect(await screen.findByText(/Access to this course has ended/)).toBeInTheDocument();
  });

  it('does not show or complete a content response for a different lesson', async () => {
    mockedFetchContent.mockResolvedValue({ ...content, lessonId: 'other-lesson' });
    renderLesson();

    expect(
      await screen.findByText('The lesson content did not match this lesson.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Lesson body')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /complete/i })).not.toBeInTheDocument();
  });
});
