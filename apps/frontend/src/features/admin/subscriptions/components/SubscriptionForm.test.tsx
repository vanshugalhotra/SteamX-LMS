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
      data: { items: [{ id: 'course-1', title: 'Robotics', status: 'ACTIVE' }] },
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

  it.each([
    ['2027-07-01', /Already renewed until 30 Jun 2028/],
    ['2027-07-15', /no access in between/],
  ])('explains a next term that starts on %s', (startDate, notice) => {
    render(
      <SubscriptionForm
        mode="renew"
        subscription={{ ...subscription, nextTerm: { startDate, endDate: '2028-06-30' } }}
        onDone={vi.fn()}
        onCancel={vi.fn()}
      />,
      { wrapper: TestRouter },
    );

    expect(screen.getByText(notice)).toBeInTheDocument();
  });

  it('updates only the editable end date and delivery limit', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();

    render(
      <SubscriptionForm
        mode="edit"
        subscription={subscription}
        onDone={onDone}
        onCancel={vi.fn()}
      />,
      { wrapper: TestRouter },
    );

    expect(screen.getByLabelText(/^Start date \*/)).toBeDisabled();
    expect(screen.getByLabelText(/^Start date \*/)).toHaveValue('2026-11-01');
    expect(screen.getByLabelText(/^End date \*/)).toHaveValue('2027-06-30');
    expect(screen.getByLabelText(/^Max deliveries \*/)).toHaveValue(4);
    await user.clear(screen.getByLabelText(/^End date \*/));
    await user.type(screen.getByLabelText(/^End date \*/), '2027-07-31');
    await user.clear(screen.getByLabelText(/^Max deliveries \*/));
    await user.type(screen.getByLabelText(/^Max deliveries \*/), '5');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(updateMutateAsyncMock).toHaveBeenCalledWith({
        id: 'subscription-1',
        body: { endDate: '2027-07-31', maxDeliveries: 5 },
      });
    });
    expect(createMutateAsyncMock).not.toHaveBeenCalled();
    expect(renewMutateAsyncMock).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/^Max deliveries \*/)).toHaveValue(5);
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

  it('sends nothing when nothing changed', async () => {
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
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(toastMock.info).toHaveBeenCalledWith('No changes to save');
    });
    expect(updateMutateAsyncMock).not.toHaveBeenCalled();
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

  it('asks before an edit ends access sooner, and names the school, course and new last day', async () => {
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
    fireEvent.change(screen.getByLabelText(/^End date \*/), { target: { value: '2027-01-05' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    const dialog = await screen.findByRole('dialog', { name: 'End access earlier?' });
    expect(dialog).toHaveTextContent(
      'The last day of Robotics for Greenfield School becomes 5 Jan 2027, not 30 Jun 2027.',
    );
    expect(updateMutateAsyncMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Save new end date' }));

    await waitFor(() => {
      expect(updateMutateAsyncMock).toHaveBeenCalled();
    });
  });

  it('keeps a one-year term when the start moves, until the end date is edited', () => {
    render(<SubscriptionForm mode="create" onDone={vi.fn()} onCancel={vi.fn()} />, {
      wrapper: TestRouter,
    });
    const start = screen.getByLabelText(/^Start date \*/);
    const end = screen.getByLabelText(/^End date \*/);
    expect(start).toHaveValue('2026-12-26');
    expect(end).toHaveValue('2027-12-25');

    fireEvent.change(start, { target: { value: '2027-04-01' } });
    expect(end).toHaveValue('2028-03-31');

    fireEvent.change(start, { target: { value: '20270-04-01' } });
    expect(end).toHaveValue('2028-03-31');

    fireEvent.change(end, { target: { value: '2027-09-30' } });
    fireEvent.change(start, { target: { value: '2027-05-01' } });
    expect(end).toHaveValue('2027-09-30');
  });

  it('warns about a term that is already over but allows it', () => {
    render(<SubscriptionForm mode="create" onDone={vi.fn()} onCancel={vi.fn()} />, {
      wrapper: TestRouter,
    });
    expect(screen.queryByText(/already over/)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Start date \*/), { target: { value: '2025-01-01' } });

    expect(
      screen.getByText('This term is already over. It will be saved as Expired.'),
    ).toBeInTheDocument();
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

  it('still explains an overlap when the other term cannot be loaded', async () => {
    const user = userEvent.setup();
    renewMutateAsyncMock.mockRejectedValue(
      new ApiError(409, 'x', { code: 'SUBSCRIPTION_OVERLAP' }),
    );
    findOverlappingTermMock.mockRejectedValue(new Error('offline'));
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
      await screen.findByText(
        'These dates overlap another subscription for this school and course.',
      ),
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

  it('starts with the preset course', () => {
    render(
      <SubscriptionForm
        mode="create"
        presetCourseId="course-1"
        onDone={vi.fn()}
        onCancel={vi.fn()}
      />,
      { wrapper: TestRouter },
    );
    expect(screen.getByLabelText(/^Course \*/)).toHaveValue('course-1');
  });

  it('starts with the preset school', () => {
    render(
      <TestRouter>
        <SubscriptionForm
          mode="create"
          presetSchool={{ id: 'school-1', name: 'Greenfield School' }}
          onDone={vi.fn()}
          onCancel={vi.fn()}
        />
      </TestRouter>,
    );

    expect(screen.getByRole('combobox', { name: /School/ })).toHaveValue('Greenfield School');
  });
});
