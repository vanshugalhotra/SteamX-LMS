import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import {
  fetchAllStudentAssignments,
  fetchAllStudentCourses,
  fetchStudentDeliveryOutline,
} from '../api/api';
import type { StudentLearningCourse, StudentLearningOutline } from '../model/types';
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
  course: { id: 'course-1', title: 'Robotics', thumbnail: { key: 'robot' } },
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
  course: {
    id: 'course-1',
    title: 'Robotics',
    thumbnail: { key: 'robot' },
    description: 'Build and program robots.',
  },
  label: 'Grade 5 Blue',
  academicYear: '2026-27',
  totalLessons: 3,
  completedLessons: 1,
  subscriptionActive: true,
};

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
});
