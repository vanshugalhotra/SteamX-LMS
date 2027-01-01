import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestRouter } from '@/test/TestRouter';
import { ApiError } from '@/lib/api-client';
import type { Delivery, DeliveryEnrollment } from '../model/types';
import { DeliveryStudentsPanel } from './DeliveryStudentsPanel';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  enroll: vi.fn(),
  remove: vi.fn(),
  studentSearch: vi.fn(),
  toastSuccess: vi.fn(),
  enrollIsPending: false,
  enrollVariables: undefined as { deliveryId: string; body: { studentIds: string[] } } | undefined,
  removeIsPending: false,
  removeVariables: undefined as { deliveryId: string; studentId: string } | undefined,
}));

vi.mock('sonner', () => ({ toast: { success: mocks.toastSuccess } }));
vi.mock('../queries', () => ({
  useDeliveryEnrollments: mocks.list,
  useEnrollDeliveryStudents: () => ({
    mutateAsync: mocks.enroll,
    isPending: mocks.enrollIsPending,
    variables: mocks.enrollVariables,
  }),
  useRemoveDeliveryStudent: () => ({
    mutateAsync: mocks.remove,
    isPending: mocks.removeIsPending,
    variables: mocks.removeVariables,
  }),
}));
vi.mock('@/features/deliveries/queries', () => ({
  useEnrollableStudentSearch: mocks.studentSearch,
}));

const delivery: Delivery = {
  id: 'delivery-id',
  schoolId: 'school-id',
  schoolName: 'Green Valley School',
  course: { id: 'course-id', title: 'Robotics', thumbnail: { key: 'robot' } },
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

const enrollment = (
  status: DeliveryEnrollment['status'],
  studentId = 'student-id',
): DeliveryEnrollment => ({
  id: `enrollment-${status.toLowerCase()}`,
  studentId,
  name: `${status} student`,
  steamxId: `STU-${status}`,
  classSection: { id: 'class-id', className: 'Grade 5', sectionName: 'Blue' },
  status,
  enrolledAt: '2026-11-18T00:00:00.000Z',
  enrolledBy: null,
  endedAt: status === 'ACTIVE' ? null : '2026-11-19T00:00:00.000Z',
  endedBy: null,
});

const studentSearchOptions = [
  { value: 'student-ada', label: 'Ada Student', description: 'STU-001' },
  { value: 'student-bea', label: 'Bea Student', description: 'STU-002' },
];

let rows: DeliveryEnrollment[] = [];
let total = 0;

beforeEach(() => {
  vi.resetAllMocks();
  rows = [];
  total = 0;
  mocks.enrollIsPending = false;
  mocks.enrollVariables = undefined;
  mocks.removeIsPending = false;
  mocks.removeVariables = undefined;
  mocks.studentSearch.mockReturnValue({
    options: studentSearchOptions,
    isPending: false,
    isError: false,
  });
  mocks.list.mockImplementation((params: { page: number; limit: number }) => ({
    data: { items: rows, page: params.page, limit: params.limit, total },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }));
});

async function chooseStudent(user: ReturnType<typeof userEvent.setup>, optionName: string) {
  await user.click(screen.getByRole('combobox', { name: 'Search students to enroll' }));
  await user.click(screen.getByRole('option', { name: optionName }));
}

describe('DeliveryStudentsPanel enrollment lifecycle', () => {
  it.each(['REMOVED', 'COMPLETED'] as const)(
    'reactivates a %s enrollment using its student ID and shows success feedback',
    async (status) => {
      const user = userEvent.setup();
      rows = [enrollment(status)];
      mocks.enroll.mockResolvedValue({ enrolled: 0, reactivated: 1, alreadyEnrolled: 0 });
      render(<DeliveryStudentsPanel delivery={delivery} />, { wrapper: TestRouter });

      await user.click(screen.getByRole('button', { name: 'Re-enroll' }));

      await waitFor(() => {
        expect(mocks.enroll).toHaveBeenCalledWith({
          deliveryId: 'delivery-id',
          body: { studentIds: ['student-id'] },
        });
      });
      expect(mocks.toastSuccess).toHaveBeenCalledWith(`${status} student is enrolled again`);
    },
  );

  it('submits all selected IDs, reports backend counts, and clears selections', async () => {
    const user = userEvent.setup();
    mocks.enroll.mockResolvedValue({ enrolled: 1, reactivated: 1, alreadyEnrolled: 2 });
    render(<DeliveryStudentsPanel delivery={delivery} />, { wrapper: TestRouter });

    await chooseStudent(user, 'Ada Student STU-001');
    await chooseStudent(user, 'Bea Student STU-002');

    await user.click(screen.getByRole('button', { name: 'Enroll 2 students' }));

    await waitFor(() => {
      expect(mocks.enroll).toHaveBeenCalledWith({
        deliveryId: 'delivery-id',
        body: { studentIds: ['student-ada', 'student-bea'] },
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      '1 student enrolled, 1 re-enrolled, 2 already enrolled',
    );
    expect(screen.queryByRole('list', { name: 'Selected students' })).not.toBeInTheDocument();
  });

  it('rejects empty submissions and keeps selected students after an error', async () => {
    const user = userEvent.setup();
    mocks.enroll.mockRejectedValue(
      new ApiError(409, 'Delivery is inactive', { code: 'DELIVERY_NOT_ACTIVE' }),
    );
    render(<DeliveryStudentsPanel delivery={delivery} />, { wrapper: TestRouter });

    expect(screen.getByRole('button', { name: 'Enroll students' })).toBeDisabled();
    await chooseStudent(user, 'Ada Student STU-001');
    await user.click(screen.getByRole('button', { name: 'Enroll 1 student' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('This delivery is inactive.');
    expect(screen.getByRole('list', { name: 'Selected students' })).toHaveTextContent(
      'Ada Student',
    );
  });

  it('disables batch enrollment when delivery or subscription eligibility blocks it', () => {
    const { rerender } = render(
      <DeliveryStudentsPanel delivery={{ ...delivery, status: 'INACTIVE' }} />,
      { wrapper: TestRouter },
    );
    expect(screen.getByRole('button', { name: 'Enroll students' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Search students to enroll' })).toBeDisabled();

    rerender(<DeliveryStudentsPanel delivery={{ ...delivery, subscriptionActive: false }} />);
    expect(screen.getByRole('button', { name: 'Enroll students' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Search students to enroll' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add a whole class' })).toBeDisabled();
    expect(screen.getByText(/subscription for this course has ended/)).toBeInTheDocument();
  });

  it('removes a student only after confirmation', async () => {
    const user = userEvent.setup();
    rows = [enrollment('ACTIVE')];
    total = 1;
    mocks.remove.mockResolvedValue(undefined);
    render(<DeliveryStudentsPanel delivery={delivery} />, { wrapper: TestRouter });

    await user.click(screen.getByRole('button', { name: 'Remove' }));
    const dialog = screen.getByRole('dialog', {
      name: 'Remove ACTIVE student from Robotics - Grade 5 Blue - 2026-27?',
    });
    expect(mocks.remove).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Remove student' }));

    await waitFor(() => {
      expect(mocks.remove).toHaveBeenCalledWith({
        deliveryId: 'delivery-id',
        studentId: 'student-id',
      });
    });
  });
});
