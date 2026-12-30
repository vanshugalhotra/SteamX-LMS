import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Course } from '../model/types';

const {
  createMutateAsync,
  updateMutateAsync,
  updateStatusMutateAsync,
  sameTitleCourse,
  toastSuccess,
} = vi.hoisted(() => ({
  sameTitleCourse: vi.fn<(title: string) => unknown>(),
  createMutateAsync: vi.fn(),
  updateMutateAsync: vi.fn(),
  updateStatusMutateAsync: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: toastSuccess },
}));

vi.mock('../queries', () => ({
  useSameTitleCourse: sameTitleCourse,
  useCreateCourse: () => ({ mutateAsync: createMutateAsync, isPending: false }),
  useUpdateCourse: () => ({ mutateAsync: updateMutateAsync, isPending: false }),
  useDeleteCourse: () => ({ mutateAsync: vi.fn() }),
  useUpdateCourseStatus: () => ({ mutateAsync: updateStatusMutateAsync, isPending: false }),
}));

import { CourseForm } from './CourseForm';

const createdCourse: Course = {
  id: 'course-1',
  title: 'Robotics',
  description: null,
  thumbnail: { key: 'robot' },
  status: 'DRAFT',
  createdAt: '2026-11-02T00:00:00.000Z',
  updatedAt: '2026-11-02T00:00:00.000Z',
};

function renderCourseForm(onDone = vi.fn()) {
  render(<CourseForm onDone={onDone} onCancel={vi.fn()} />, { wrapper: TestRouter });
  return onDone;
}

describe('CourseForm', () => {
  beforeEach(() => {
    createMutateAsync.mockReset();
    updateMutateAsync.mockReset();
    updateStatusMutateAsync.mockReset();
    toastSuccess.mockReset();
    sameTitleCourse.mockReset();
  });

  it('creates courses as drafts by default', async () => {
    const user = userEvent.setup();
    const onDone = renderCourseForm();
    createMutateAsync.mockResolvedValue(createdCourse);

    await user.type(screen.getByRole('textbox', { name: /Course title/ }), 'Robotics');
    await user.click(screen.getByRole('radio', { name: 'Rocket' }));
    await user.click(screen.getByRole('button', { name: 'Add course' }));

    await waitFor(() => {
      expect(createMutateAsync).toHaveBeenCalledWith({
        title: 'Robotics',
        description: null,
        thumbnailKey: 'rocket',
      });
    });
    expect(updateStatusMutateAsync).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledWith('course-1');
    expect(toastSuccess).toHaveBeenCalledWith('Course created as a draft');
  });

  it('saves only the thumbnail when only that changed', async () => {
    const user = userEvent.setup();
    updateMutateAsync.mockResolvedValue(createdCourse);
    render(<CourseForm course={createdCourse} onCancel={vi.fn()} />, { wrapper: TestRouter });

    expect(screen.getByRole('radio', { name: 'Robot' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Planet' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(updateMutateAsync).toHaveBeenCalledWith({
        id: 'course-1',
        body: { thumbnailKey: 'planet' },
      });
    });
  });
});
