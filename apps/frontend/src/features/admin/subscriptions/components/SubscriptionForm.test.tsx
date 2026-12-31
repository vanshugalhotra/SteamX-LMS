import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestRouter } from '@/test/TestRouter';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import type { Subscription } from '../model/types';

const {
  useCoursesMock,
  useSchoolSearchMock,
  useCreateSubscriptionMock,
  useRenewSubscriptionMock,
  useUpdateSubscriptionMock,
  createMutateAsyncMock,
  renewMutateAsyncMock,
  updateMutateAsyncMock,
  findOverlappingTermMock,
  toastMock,
} = vi.hoisted(() => ({
  toastMock: { success: vi.fn(), info: vi.fn() },
  useCoursesMock: vi.fn(),
  useSchoolSearchMock: vi.fn(),
  useCreateSubscriptionMock: vi.fn(),
  useRenewSubscriptionMock: vi.fn(),
  useUpdateSubscriptionMock: vi.fn(),
  createMutateAsyncMock: vi.fn(),
  renewMutateAsyncMock: vi.fn(),
  updateMutateAsyncMock: vi.fn(),
  findOverlappingTermMock: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: toastMock }));
vi.mock('@/features/admin/courses/queries', () => ({
  useCourses: useCoursesMock,
}));
vi.mock('@/features/admin/schools/queries', () => ({
  useSchoolSearch: useSchoolSearchMock,
}));
vi.mock('../api/api', () => ({ findOverlappingTerm: findOverlappingTermMock }));
vi.mock('../queries', () => ({
  useCreateSubscription: useCreateSubscriptionMock,
  useRenewSubscription: useRenewSubscriptionMock,
  useUpdateSubscription: useUpdateSubscriptionMock,
}));

import { SubscriptionForm } from './SubscriptionForm';

const subscription: Subscription = {
  id: 'subscription-1',
  schoolId: 'school-1',
  courseId: 'course-1',
  schoolName: 'Greenfield School',
  courseTitle: 'Robotics',
  courseThumbnail: { key: 'robot' },
  startDate: '2026-11-01',
  endDate: '2027-06-30',
  maxDeliveries: 4,
  createdAt: '2026-10-25T00:00:00.000Z',
  status: 'ACTIVE',
  activeDeliveries: 2,
  nextTerm: null,
};

describe('SubscriptionForm', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime('2026-12-26T12:00:00Z');
    findOverlappingTermMock.mockReset();
    toastMock.info.mockClear();
    useCoursesMock.mockClear();
    useCoursesMock.mockReturnValue({
      data: {
        items: [
          { id: 'course-1', title: 'Robotics', status: 'ACTIVE', thumbnail: { key: 'robot' } },
        ],
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    useSchoolSearchMock.mockReturnValue({
      options: [{ value: 'school-1', label: 'Greenfield School' }],
      isPending: false,
      isError: false,
    });
    createMutateAsyncMock.mockReset().mockResolvedValue(subscription);
    renewMutateAsyncMock.mockReset().mockResolvedValue(subscription);
    updateMutateAsyncMock.mockReset().mockResolvedValue(subscription);
    useCreateSubscriptionMock.mockReturnValue({
      mutateAsync: createMutateAsyncMock,
      isPending: false,
    });
    useRenewSubscriptionMock.mockReturnValue({
      mutateAsync: renewMutateAsyncMock,
      isPending: false,
    });
    useUpdateSubscriptionMock.mockReturnValue({
      mutateAsync: updateMutateAsyncMock,
      isPending: false,
    });
  });

  afterEach(() => vi.useRealTimers());

  it('creates a subscription with the selected school, course, dates, and limit', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();

    render(<SubscriptionForm mode="create" onDone={onDone} onCancel={vi.fn()} />, {
      wrapper: TestRouter,
    });

    await user.click(screen.getByRole('combobox', { name: 'School (required)' }));
    await user.click(screen.getByRole('option', { name: 'Greenfield School' }));
    await user.selectOptions(screen.getByLabelText(/^Course \*/), 'course-1');
    fireEvent.change(screen.getByLabelText(/^Start date \*/), {
      target: { value: '2026-11-01' },
    });
    fireEvent.change(screen.getByLabelText(/^End date \*/), {
      target: { value: '2027-06-30' },
    });
    await user.clear(screen.getByLabelText(/^Max deliveries \*/));
    await user.type(screen.getByLabelText(/^Max deliveries \*/), '4');
    await user.click(screen.getByRole('button', { name: 'Create subscription' }));

    await waitFor(() => {
      expect(createMutateAsyncMock).toHaveBeenCalledWith({
        schoolId: 'school-1',
        courseId: 'course-1',
        startDate: '2026-11-01',
        endDate: '2027-06-30',
        maxDeliveries: 4,
      });
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('rejects a reversed date range before making the request', async () => {
    const user = userEvent.setup();

    render(<SubscriptionForm mode="create" onDone={vi.fn()} onCancel={vi.fn()} />, {
      wrapper: TestRouter,
    });

    await user.click(screen.getByRole('combobox', { name: 'School (required)' }));
    await user.click(screen.getByRole('option', { name: 'Greenfield School' }));
    await user.selectOptions(screen.getByLabelText(/^Course \*/), 'course-1');
    fireEvent.change(screen.getByLabelText(/^Start date \*/), {
      target: { value: '2027-06-30' },
    });
    fireEvent.change(screen.getByLabelText(/^End date \*/), {
      target: { value: '2027-06-29' },
    });
    await user.type(screen.getByLabelText(/^Max deliveries \*/), '4');
    await user.click(screen.getByRole('button', { name: 'Create subscription' }));

    expect(
      await screen.findByText('End date must be on or after the start date.'),
    ).toBeInTheDocument();
    expect(createMutateAsyncMock).not.toHaveBeenCalled();
  });

  it('requires a delivery limit instead of defaulting new subscriptions to one', async () => {
    const user = userEvent.setup();

    render(<SubscriptionForm mode="create" onDone={vi.fn()} onCancel={vi.fn()} />, {
      wrapper: TestRouter,
    });

    await user.click(screen.getByRole('combobox', { name: 'School (required)' }));
    await user.click(screen.getByRole('option', { name: 'Greenfield School' }));
    await user.selectOptions(screen.getByLabelText(/^Course \*/), 'course-1');
    await user.click(screen.getByRole('button', { name: 'Create subscription' }));

    expect(await screen.findByText('Enter a number greater than 0.')).toBeInTheDocument();
    expect(createMutateAsyncMock).not.toHaveBeenCalled();
  });

  it('renews after the current term and keeps the existing delivery limit', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();

    render(
      <SubscriptionForm
        mode="renew"
        subscription={subscription}
        onDone={onDone}
        onCancel={vi.fn()}
      />,
      { wrapper: TestRouter },
    );

    expect(useCoursesMock).toHaveBeenCalledWith(
      { page: 1, limit: 100, q: '', status: 'ACTIVE' },
      { enabled: false },
    );
    expect(screen.getByLabelText(/^Start date \*/)).toHaveValue('2027-07-01');
    expect(screen.getByLabelText(/^End date \*/)).toHaveValue('2028-06-30');
    expect(screen.getByLabelText(/^Max deliveries \*/)).toHaveValue(4);
    await user.click(screen.getByRole('button', { name: 'Renew subscription' }));

    await waitFor(() => {
      expect(renewMutateAsyncMock).toHaveBeenCalledWith({
        id: 'subscription-1',
        body: {
          startDate: '2027-07-01',
          endDate: '2028-06-30',
          maxDeliveries: 4,
        },
      });
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('asks before an edit ends access now', async () => {
    const user = userEvent.setup();
    render(
      <SubscriptionForm
        mode="edit"
        subscription={subscription}
        onDone={vi.fn()}
        onCancel={vi.fn()}
      />,
      { wrapper: TestRouter },
    );
    fireEvent.change(screen.getByLabelText(/^End date \*/), { target: { value: '2026-12-25' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    const dialog = await screen.findByRole('dialog', { name: 'End access now?' });
    expect(dialog).toHaveTextContent(
      'The end date is before today. Greenfield School loses Robotics now. 2 active deliveries are affected.',
    );
    expect(updateMutateAsyncMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'End access' }));
    await waitFor(() => {
      expect(updateMutateAsyncMock).toHaveBeenCalledWith({
        id: 'subscription-1',
        body: { endDate: '2026-12-25' },
      });
    });
  });

  it('sends only the changed field', async () => {
    const user = userEvent.setup();
    render(
      <SubscriptionForm
        mode="edit"
        subscription={subscription}
        onDone={vi.fn()}
        onCancel={vi.fn()}
      />,
      { wrapper: TestRouter },
    );
    await user.clear(screen.getByLabelText(/^Max deliveries \*/));
    await user.type(screen.getByLabelText(/^Max deliveries \*/), '5');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(updateMutateAsyncMock).toHaveBeenCalledWith({
        id: 'subscription-1',
        body: { maxDeliveries: 5 },
      });
    });
  });

  it('follows newer server data in untouched fields only', async () => {
    const user = userEvent.setup();
    const form = (current: Subscription) => (
      <TestRouter>
        <SubscriptionForm mode="edit" subscription={current} onDone={vi.fn()} onCancel={vi.fn()} />
      </TestRouter>
    );
    const { rerender } = render(form(subscription));
    await user.clear(screen.getByLabelText(/^Max deliveries \*/));
    await user.type(screen.getByLabelText(/^Max deliveries \*/), '5');

    rerender(form({ ...subscription, endDate: '2027-01-31', maxDeliveries: 8 }));

    await waitFor(() => {
      expect(screen.getByLabelText(/^End date \*/)).toHaveValue('2027-01-31');
    });
    expect(screen.getByLabelText(/^Max deliveries \*/)).toHaveValue(5);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(updateMutateAsyncMock).toHaveBeenCalledWith({
        id: 'subscription-1',
        body: { maxDeliveries: 5 },
      });
    });
  });

  it('names the term that overlaps', async () => {
    const user = userEvent.setup();
    renewMutateAsyncMock.mockRejectedValue(
      new ApiError(409, 'x', { code: 'SUBSCRIPTION_OVERLAP' }),
    );
    findOverlappingTermMock.mockResolvedValue({ startDate: '2027-07-05', endDate: '2027-10-25' });
    render(
      <SubscriptionForm
        mode="renew"
        subscription={subscription}
        onDone={vi.fn()}
        onCancel={vi.fn()}
      />,
      { wrapper: TestRouter },
    );
    await user.click(screen.getByRole('button', { name: 'Renew subscription' }));

    expect(
      await screen.findByText('Overlaps the term 5 Jul 2027 to 25 Oct 2027.'),
    ).toBeInTheDocument();
  });

  it('warns when a renewal allows fewer deliveries than exist', async () => {
    const user = userEvent.setup();
    render(
      <SubscriptionForm
        mode="renew"
        subscription={subscription}
        onDone={vi.fn()}
        onCancel={vi.fn()}
      />,
      { wrapper: TestRouter },
    );
    const limit = screen.getByLabelText(/^Max deliveries \*/);
    await user.clear(limit);
    await user.type(limit, '1');

    expect(
      screen.getByText('Existing deliveries stay, but no new ones can be created.'),
    ).toBeInTheDocument();
  });
});
