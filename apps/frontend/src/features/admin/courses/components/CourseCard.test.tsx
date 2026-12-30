import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Course } from '../model/types';

const { updateStatusMutateAsync, deleteMock, toastSuccess, toastError, useCourseOutlineMock } =
  vi.hoisted(() => ({
    deleteMock: vi.fn(),
    updateStatusMutateAsync: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
    useCourseOutlineMock: vi.fn(),
  }));

vi.mock('../queries', () => ({
  useCourseOutline: useCourseOutlineMock,
  useDeleteCourse: () => ({ mutateAsync: deleteMock }),
  useUpdateCourseStatus: () => ({ mutateAsync: updateStatusMutateAsync, isPending: false }),
}));

vi.mock('sonner', () => ({
  toast: { success: toastSuccess, error: toastError },
}));

vi.mock('@/components/ui/confirm-dialog', () => ({
  ConfirmDialog: ({
    open,
    confirmLabel,
    title,
    description,
    onConfirm,
    children,
  }: {
    open: boolean;
    confirmLabel: string;
    title: string;
    description: string;
    onConfirm: () => void;
    children?: ReactNode;
  }) =>
    open ? (
      <div>
        <p>{title}</p>
        <p>{description}</p>
        <button type="button" onClick={onConfirm}>
          Confirm {confirmLabel}
        </button>
        {children}
      </div>
    ) : null,
}));

import { CourseCard } from './CourseCard';

const course: Course = {
  id: 'course-1',
  title: 'Robotics',
  description: 'Build classroom robots.',
  status: 'DRAFT',
  createdAt: '2026-11-02T00:00:00.000Z',
  updatedAt: '2026-11-02T00:00:00.000Z',
};

function renderCard(item = course) {
  return render(
    <TestRouter>
      <CourseCard course={item} />
    </TestRouter>,
  );
}

describe('CourseCard actions menu', () => {
  beforeEach(() => {
    updateStatusMutateAsync.mockReset();
    deleteMock.mockReset();
    toastSuccess.mockReset();
    toastError.mockReset();
    useCourseOutlineMock.mockReturnValue({
      data: { modules: [{ lessons: [{}, {}] }] },
      isPending: false,
      isError: false,
    });
  });

  it('confirms before publishing a draft course', async () => {
    const user = userEvent.setup();
    updateStatusMutateAsync.mockResolvedValue({ ...course, status: 'ACTIVE' });
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Actions for Robotics' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Publish' }));

    expect(screen.getByText('Publish “Robotics”?')).toBeVisible();
    expect(
      screen.getByText(/This does not publish what is inside.*It can’t go back to Draft/),
    ).toBeVisible();
    expect(updateStatusMutateAsync).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Confirm Publish' }));

    expect(updateStatusMutateAsync).toHaveBeenCalledWith({ id: 'course-1', status: 'ACTIVE' });
    expect(toastSuccess).toHaveBeenCalledWith('Course published');
  });

  it('deletes a course after confirmation', async () => {
    const user = userEvent.setup();
    deleteMock.mockResolvedValue(null);
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Actions for Robotics' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    expect(deleteMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Confirm Delete' }));

    expect(deleteMock).toHaveBeenCalledExactlyOnceWith('course-1');
    expect(toastSuccess).toHaveBeenCalledWith('Course deleted');
  });
});
