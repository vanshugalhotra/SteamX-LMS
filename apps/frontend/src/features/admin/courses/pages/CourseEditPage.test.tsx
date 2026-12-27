import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestRouter } from '@/test/TestRouter';
import { ApiError } from '@/lib/api-client';

const { useCourseMock } = vi.hoisted(() => ({ useCourseMock: vi.fn() }));

vi.mock('../queries', () => ({ useCourse: useCourseMock }));
vi.mock('../components/CourseForm', () => ({ CourseForm: () => <p>Course form</p> }));

import { CourseEditPage } from './CourseEditPage';

const course = { id: 'course-1', title: 'Robotics' };

function renderPage(result: { data?: typeof course; error: unknown }) {
  useCourseMock.mockReturnValue({ ...result, isPending: false, refetch: vi.fn() });
  render(<CourseEditPage />, { wrapper: TestRouter });
}

describe('CourseEditPage', () => {
  beforeEach(() => {
    useCourseMock.mockReset();
  });

  it('keeps the form when a background refetch fails', () => {
    renderPage({ data: course, error: new ApiError(500, 'Server error') });
    expect(screen.getByText('Course form')).toBeInTheDocument();
  });

  it('replaces the form when the course is gone', () => {
    renderPage({ data: course, error: new ApiError(404, 'Not found') });
    expect(screen.getByText('Course not found')).toBeInTheDocument();
    expect(screen.queryByText('Course form')).not.toBeInTheDocument();
  });
});
