import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TestRouter } from '@/test/TestRouter';
import type { Delivery } from '../model/types';
import { DeliveryTeachersPanel } from './DeliveryTeachersPanel';

vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));
const { teacher } = vi.hoisted(() => ({
  teacher: (id: string, name: string, accountStatus: 'ACTIVE' | 'INACTIVE') => ({
    id: `assignment-${id}`,
    teacherId: id,
    name,
    steamxId: `NS-${id}`,
    accountStatus,
    assignedAt: '2026-11-10T09:00:00.000Z',
  }),
}));
vi.mock('../queries', () => ({
  useDeliveryTeachers: () => ({
    data: {
      items: [
        teacher('teacher-1', 'Ava Rivers', 'ACTIVE'),
        teacher('teacher-2', 'Sam Lake', 'INACTIVE'),
      ],
      page: 1,
      limit: 20,
      total: 2,
    },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useAssignDeliveryTeacher: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useRemoveDeliveryTeacher: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
    variables: undefined,
  }),
  useDeliveryEnrollments: () => ({
    data: { items: [], page: 1, limit: 20, total: 0 },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useEnrollDeliveryStudents: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useRemoveDeliveryStudent: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
    variables: undefined,
  }),
}));
vi.mock('@/features/admin/users/queries', () => ({
  useActiveTeacherSearch: () => ({ options: [], isPending: false, isError: false }),
}));
vi.mock('@/features/deliveries/queries', () => ({
  useEnrollableStudentSearch: () => ({ options: [], isPending: false, isError: false }),
}));
vi.mock('./AddClassDialog', () => ({ AddClassDialog: () => null }));

const delivery: Delivery = {
  id: 'delivery-id',
  schoolId: 'school-id',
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

describe('delivery management panels', () => {
  it('prevents teacher assignment when the delivery is inactive', () => {
    render(<DeliveryTeachersPanel delivery={{ ...delivery, status: 'INACTIVE' }} />, {
      wrapper: TestRouter,
    });

    expect(
      screen.queryByRole('combobox', { name: 'Search active teachers' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Inactive deliveries can't take new teachers.")).toBeInTheDocument();
  });

  it('warns only when the last teacher who can work is removed', async () => {
    const user = userEvent.setup();
    render(<DeliveryTeachersPanel delivery={delivery} />, { wrapper: TestRouter });
    const [removeActive, removeInactive] = screen.getAllByRole('button', { name: /^Remove .+/ });

    await user.click(removeInactive);
    expect(screen.getByRole('dialog')).toHaveTextContent('Submissions and grades stay.');
    expect(screen.queryByText(/This is the only active teacher/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await user.click(removeActive);
    expect(screen.getByText(/This is the only active teacher/)).toBeInTheDocument();
  });
});
