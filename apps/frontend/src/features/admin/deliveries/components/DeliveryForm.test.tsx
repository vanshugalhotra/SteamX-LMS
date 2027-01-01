import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestRouter } from '@/test/TestRouter';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Delivery } from '@/features/deliveries/model/types';

const {
  useCoursesMock,
  useSubscriptionsMock,
  useSchoolSearchMock,
  useCreateDeliveryMock,
  useUpdateDeliveryLabelMock,
  createMutateAsyncMock,
  renameMutateAsyncMock,
  toastSuccess,
} = vi.hoisted(() => ({
  useCoursesMock: vi.fn(),
  useSubscriptionsMock: vi.fn(),
  useSchoolSearchMock: vi.fn(),
  useCreateDeliveryMock: vi.fn(),
  useUpdateDeliveryLabelMock: vi.fn(),
  createMutateAsyncMock: vi.fn(),
  renameMutateAsyncMock: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { success: toastSuccess } }));
vi.mock('@/features/admin/courses/queries', () => ({ useCourses: useCoursesMock }));
vi.mock('@/features/admin/schools/queries', () => ({ useSchoolSearch: useSchoolSearchMock }));
vi.mock('@/features/admin/subscriptions/queries', () => ({
  useSubscriptions: useSubscriptionsMock,
}));
vi.mock('../queries', () => ({
  useCreateDelivery: useCreateDeliveryMock,
  useUpdateDeliveryLabel: useUpdateDeliveryLabelMock,
}));

import { ApiError } from '@/lib/api-client';
import { DeliveryForm } from './DeliveryForm';
import { RenameDeliveryDialog } from './RenameDeliveryDialog';

const delivery: Delivery = {
  id: 'delivery-1',
  schoolId: 'school-1',
  schoolName: 'Green Valley School',
  course: { id: 'course-1', title: 'Robotics', thumbnail: { key: 'robot' } },
  label: 'Grade 5 Blue',
  academicYear: '2026-27',
  status: 'ACTIVE',
  displayName: 'Robotics - Grade 5 Blue - 2026-27',
  subscriptionActive: true,
  activeTeachers: [{ id: 'teacher-1', name: 'Ava Rivers' }],
  activeStudentCount: 24,
  createdAt: '2026-11-18T00:00:00.000Z',
  updatedAt: '2026-11-18T00:00:00.000Z',
};

const subscription = {
  id: 'subscription-1',
  courseId: 'course-1',
  courseTitle: 'Robotics',
  courseThumbnail: { key: 'robot' },
  endDate: '2026-12-24',
  maxDeliveries: 5,
  activeDeliveries: 2,
};

function mockSubscriptions(items: (typeof subscription)[]) {
  useSubscriptionsMock.mockReturnValue({
    data: { items },
    isPending: false,
    isPlaceholderData: false,
    error: null,
    refetch: vi.fn(),
  });
}

describe('DeliveryForm', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime('2026-11-26T12:00:00Z');
    mockSubscriptions([subscription]);
    useCoursesMock.mockReturnValue({
      data: { items: [{ id: 'course-1', title: 'Robotics' }] },
      error: null,
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    useSchoolSearchMock.mockReturnValue({
      options: [{ value: 'school-1', label: 'North School' }],
      isPending: false,
      isError: false,
    });
    createMutateAsyncMock.mockReset().mockResolvedValue(delivery);
    renameMutateAsyncMock.mockReset().mockResolvedValue(delivery);
    useCreateDeliveryMock.mockReturnValue({ mutateAsync: createMutateAsyncMock, isPending: false });
    useUpdateDeliveryLabelMock.mockReturnValue({
      mutateAsync: renameMutateAsyncMock,
      isPending: false,
    });
    toastSuccess.mockReset();
  });

  afterEach(() => vi.useRealTimers());

  it('creates a delivery with the selected school, course, year, and name', async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    render(<DeliveryForm onCreated={onCreated} onCancel={vi.fn()} />, {
      wrapper: TestRouter,
    });

    await user.click(screen.getByRole('combobox', { name: 'School (required)' }));
    await user.click(screen.getByRole('option', { name: 'North School' }));
    await user.selectOptions(screen.getByLabelText(/^Course \*/), 'course-1');
    await user.selectOptions(screen.getByLabelText(/^Academic year \*/), '2026-27');
    await user.type(screen.getByLabelText(/^Delivery name \*/), 'Grade 5 Blue');
    await user.click(screen.getByRole('button', { name: 'Create delivery' }));

    await waitFor(() => {
      expect(createMutateAsyncMock).toHaveBeenCalledWith({
        schoolId: 'school-1',
        courseId: 'course-1',
        academicYear: '2026-27',
        label: 'Grade 5 Blue',
      });
    });
    expect(onCreated).toHaveBeenCalledExactlyOnceWith(delivery);
    expect(toastSuccess).toHaveBeenCalledWith(
      'Delivery created. Assign a teacher, then add students.',
    );
  });

  function renderPreset() {
    render(
      <DeliveryForm
        presetSchool={{ id: 'school-1', name: 'North School' }}
        presetCourseId="course-1"
        onCreated={vi.fn()}
        onCancel={vi.fn()}
      />,
      { wrapper: TestRouter },
    );
  }

  it('does not submit a course whose delivery limit is reached', async () => {
    const user = userEvent.setup();
    mockSubscriptions([{ ...subscription, activeDeliveries: 5 }]);
    renderPreset();

    expect(screen.getByRole('link', { name: /Edit limit/ })).toHaveAttribute('target', '_blank');

    await user.selectOptions(screen.getByLabelText(/^Academic year \*/), '2026-27');
    await user.type(screen.getByLabelText(/^Delivery name \*/), 'Grade 5 Blue');
    await user.click(screen.getByRole('button', { name: 'Create delivery' }));

    expect(
      await screen.findByText('Raise the limit or choose another course.'),
    ).toBeInTheDocument();
    expect(createMutateAsyncMock).not.toHaveBeenCalled();
  });

  it('requires an academic year, because it cannot be changed later', async () => {
    const user = userEvent.setup();
    renderPreset();

    expect(
      screen.getByText('Robotics: 2 of 5 deliveries used. The subscription ends on 24 Dec 2026.'),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Delivery name \*/), 'Grade 5 Blue');
    await user.click(screen.getByRole('button', { name: 'Create delivery' }));

    expect(await screen.findByText('Choose an academic year.')).toBeInTheDocument();
    expect(createMutateAsyncMock).not.toHaveBeenCalled();
  });

  it('moves to the delivery name when the server refuses it', async () => {
    const user = userEvent.setup();
    createMutateAsyncMock.mockRejectedValue(
      new ApiError(409, 'Exists', { code: 'DELIVERY_ALREADY_EXISTS' }),
    );
    renderPreset();
    await user.selectOptions(screen.getByLabelText(/^Academic year \*/), '2026-27');
    await user.type(screen.getByLabelText(/^Delivery name \*/), 'Grade 5 Blue');
    await user.click(screen.getByRole('button', { name: 'Create delivery' }));

    expect(await screen.findByText(/A delivery with this name already exists/)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByLabelText(/^Delivery name \*/)).toHaveFocus();
    });
  });
});

describe('RenameDeliveryDialog', () => {
  it('updates only the delivery name', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<RenameDeliveryDialog delivery={delivery} onClose={onClose} />);

    const name = screen.getByLabelText(/^Name \*/);
    await user.clear(name);
    await user.type(name, 'Grade 5 Green');
    await user.click(screen.getByRole('button', { name: 'Save name' }));

    await waitFor(() => {
      expect(renameMutateAsyncMock).toHaveBeenCalledWith({
        id: 'delivery-1',
        body: { label: 'Grade 5 Green' },
      });
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
