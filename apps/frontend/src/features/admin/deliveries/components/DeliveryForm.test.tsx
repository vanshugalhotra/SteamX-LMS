import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import type { Delivery } from '../model/types';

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

import { DeliveryForm } from './DeliveryForm';

const delivery: Delivery = {
  id: 'delivery-1',
  schoolId: 'school-1',
  course: { id: 'course-1', title: 'Robotics' },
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

  it('creates a delivery with the selected school, course, year, and name', async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    render(<DeliveryForm mode="create" onCreated={onCreated} onCancel={vi.fn()} />, {
      wrapper: TestRouter,
    });

    await user.click(screen.getByRole('combobox', { name: 'School (required)' }));
    await user.click(screen.getByRole('option', { name: 'North School' }));
    await user.selectOptions(screen.getByLabelText(/^Course \*/), 'course-1');
    await user.type(screen.getByLabelText(/^Academic year \*/), '2026-27');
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
        mode="create"
        presetSchool={{ id: 'school-1', name: 'North School' }}
        presetCourseId="course-1"
        onCreated={vi.fn()}
        onCancel={vi.fn()}
      />,
      { wrapper: TestRouter },
    );
  }

  it('starts with the preset school and course, and shows the room left', () => {
    renderPreset();

    expect(screen.getByRole('combobox', { name: 'School (required)' })).toHaveValue('North School');
    expect(screen.getByLabelText(/^Course \*/)).toHaveValue('course-1');
    expect(
      screen.getByRole('option', { name: 'Robotics · 2 of 5 used · until 24 Dec 2026' }),
    ).toBeEnabled();
  });

  it('does not submit a course whose delivery limit is reached', async () => {
    const user = userEvent.setup();
    mockSubscriptions([{ ...subscription, activeDeliveries: 5 }]);
    renderPreset();

    expect(
      screen.getByRole('option', { name: 'Robotics · 5 of 5 used · limit reached' }),
    ).toBeDisabled();
    expect(screen.getByRole('link', { name: /Edit limit/ })).toHaveAttribute('target', '_blank');

    await user.type(screen.getByLabelText(/^Academic year \*/), '2026-27');
    await user.type(screen.getByLabelText(/^Delivery name \*/), 'Grade 5 Blue');
    await user.click(screen.getByRole('button', { name: 'Create delivery' }));

    expect(await screen.findByText('Choose a course.')).toBeInTheDocument();
    expect(createMutateAsyncMock).not.toHaveBeenCalled();
  });

  it('offers to add a subscription when the school has none', () => {
    mockSubscriptions([]);
    renderPreset();

    expect(screen.getByText(/This school has no current subscription/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Add subscription/ })).toHaveAttribute(
      'href',
      '/steamx/admin/subscriptions/new?schoolId=school-1',
    );
  });

  it('rejects a full academic year instead of cutting it to a valid-looking one', async () => {
    const user = userEvent.setup();
    renderPreset();

    await user.type(screen.getByLabelText(/^Academic year \*/), '2026-2027');
    await user.type(screen.getByLabelText(/^Delivery name \*/), 'Grade 5 Blue');
    await user.click(screen.getByRole('button', { name: 'Create delivery' }));

    expect(
      await screen.findByText('Enter the academic year in YYYY-YY format, such as 2026-27.'),
    ).toBeInTheDocument();
    expect(createMutateAsyncMock).not.toHaveBeenCalled();
  });

  it('shows a duplicate name under the delivery name', async () => {
    const user = userEvent.setup();
    createMutateAsyncMock.mockRejectedValue(
      new ApiError(409, 'x', { code: 'DELIVERY_ALREADY_EXISTS' }),
    );
    renderPreset();

    await user.type(screen.getByLabelText(/^Academic year \*/), '2026-27');
    await user.type(screen.getByLabelText(/^Delivery name \*/), 'Grade 5 Blue');
    await user.click(screen.getByRole('button', { name: 'Create delivery' }));

    await waitFor(() => {
      expect(screen.getByLabelText(/^Delivery name \*/)).toHaveAccessibleDescription(
        'A delivery with this name already exists for this school, course and year.',
      );
    });
  });

  it('rejects an invalid academic-year format without creating a delivery', async () => {
    const user = userEvent.setup();
    render(<DeliveryForm mode="create" onCreated={vi.fn()} onCancel={vi.fn()} />, {
      wrapper: TestRouter,
    });

    await user.click(screen.getByRole('combobox', { name: 'School (required)' }));
    await user.click(screen.getByRole('option', { name: 'North School' }));
    await user.selectOptions(screen.getByLabelText(/^Course \*/), 'course-1');
    await user.type(screen.getByLabelText(/^Academic year \*/), '2026/27');
    await user.type(screen.getByLabelText(/^Delivery name \*/), 'Grade 5 Blue');
    await user.click(screen.getByRole('button', { name: 'Create delivery' }));

    expect(
      await screen.findByText('Enter the academic year in YYYY-YY format, such as 2026-27.'),
    ).toBeInTheDocument();
    expect(createMutateAsyncMock).not.toHaveBeenCalled();
  });

  it('updates only the delivery name when renaming', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    render(
      <DeliveryForm
        mode="rename"
        delivery={delivery}
        onDone={onDone}
        onCancel={vi.fn()}
        onBusyChange={vi.fn()}
      />,
      { wrapper: TestRouter },
    );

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
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
