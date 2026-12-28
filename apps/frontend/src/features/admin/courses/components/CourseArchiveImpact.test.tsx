import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  useSubscriptions: vi.fn(),
  useDeliveries: vi.fn(),
  useCourseOutline: vi.fn(),
}));
vi.mock('@/features/admin/subscriptions/queries', () => ({
  useSubscriptions: mocks.useSubscriptions,
}));
vi.mock('@/features/admin/deliveries/queries', () => ({ useDeliveries: mocks.useDeliveries }));
vi.mock('../queries', () => ({ useCourseOutline: mocks.useCourseOutline }));

import { CourseArchiveImpact } from './CourseArchiveImpact';

beforeEach(() => {
  mocks.useSubscriptions.mockReturnValue({ data: { total: 2 } });
  mocks.useDeliveries.mockReturnValue({ data: { total: 3 } });
  mocks.useCourseOutline.mockReturnValue({
    data: {
      modules: [
        { status: 'ACTIVE', lessons: [{ status: 'ACTIVE' }, { status: 'DRAFT' }] },
        { status: 'DRAFT', lessons: [] },
      ],
    },
  });
});

const count = (label: string) => screen.getByText(label).nextElementSibling;

it('counts what is active in this course only', () => {
  render(<CourseArchiveImpact courseId="course-1" />);
  expect(mocks.useDeliveries).toHaveBeenCalledWith(
    expect.objectContaining({ courseId: 'course-1', status: 'ACTIVE', limit: 1 }),
  );
  expect(count('Schools with an active subscription')).toHaveTextContent('2');
  expect(count('Active deliveries')).toHaveTextContent('3');
  expect(count('Published modules')).toHaveTextContent('1');
  expect(count('Published lessons')).toHaveTextContent('1');
});

it('leaves out a count that failed to load', () => {
  mocks.useDeliveries.mockReturnValue({ data: undefined, isError: true });
  render(<CourseArchiveImpact courseId="course-1" />);
  expect(screen.queryByText('Active deliveries')).not.toBeInTheDocument();
  expect(count('Published modules')).toHaveTextContent('1');
});

it('warns only when a school uses the course', () => {
  const { unmount } = render(<CourseArchiveImpact courseId="course-1" />);
  expect(screen.getByText('Schools are using this course')).toBeInTheDocument();
  unmount();

  mocks.useSubscriptions.mockReturnValue({ data: { total: 0 } });
  mocks.useDeliveries.mockReturnValue({ data: { total: 0 } });
  render(<CourseArchiveImpact courseId="course-1" />);
  expect(screen.queryByText('Schools are using this course')).not.toBeInTheDocument();
});
