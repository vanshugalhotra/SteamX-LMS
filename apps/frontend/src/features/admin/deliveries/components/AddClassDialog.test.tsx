import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnrollableStudent } from '@/features/deliveries/model/types';
import type { Delivery } from '../model/types';

const mocks = vi.hoisted(() => ({
  enroll: vi.fn(),
  useEnrollableClass: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { success: mocks.toastSuccess } }));
vi.mock('@/features/admin/class-sections/queries', () => ({
  useClassSectionSearch: () => ({
    options: [{ value: 'class-1', label: 'Grade 5 - A' }],
    isPending: false,
    isError: false,
  }),
}));
vi.mock('@/features/deliveries/queries', () => ({
  useEnrollableClass: mocks.useEnrollableClass,
}));
vi.mock('../queries', () => ({
  useEnrollDeliveryStudents: () => ({ mutateAsync: mocks.enroll, isPending: false }),
}));

import { AddClassDialog } from './AddClassDialog';

const delivery = { id: 'delivery-1', schoolId: 'school-1' } as Delivery;

const student = (
  id: string,
  name: string,
  previousEnrollment: EnrollableStudent['previousEnrollment'] = null,
): EnrollableStudent => ({
  id,
  name,
  steamxId: `NS-${id}`,
  classSection: { id: 'class-1', className: 'Grade 5', sectionName: 'A' },
  previousEnrollment,
});

async function openClass() {
  const user = userEvent.setup();
  const onClose = vi.fn();
  render(<AddClassDialog delivery={delivery} onClose={onClose} />);
  await user.click(screen.getByRole('combobox', { name: 'Class' }));
  await user.click(screen.getByRole('option', { name: 'Grade 5 - A' }));
  return { user, onClose };
}

describe('AddClassDialog', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.useEnrollableClass.mockImplementation((_deliveryId: string, classSectionId: string) => ({
      data: classSectionId
        ? [
            student('ada', 'Ada Student'),
            student('bea', 'Bea Student'),
            student('drew', 'Drew Foster', 'REMOVED'),
          ]
        : undefined,
      isPending: !classSectionId,
      isSuccess: Boolean(classSectionId),
      isError: false,
    }));
  });

  it('leaves out students who were removed earlier unless the admin ticks them', async () => {
    mocks.enroll.mockResolvedValue({ enrolled: 2, reactivated: 0, alreadyEnrolled: 0 });
    const { user, onClose } = await openClass();

    expect(screen.getByRole('checkbox', { name: /Ada Student/ })).toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: /Drew Foster.*Removed earlier/ }),
    ).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Enroll 2 students' }));

    await waitFor(() => {
      expect(mocks.enroll).toHaveBeenCalledExactlyOnceWith({
        deliveryId: 'delivery-1',
        body: { studentIds: ['ada', 'bea'] },
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('2 students enrolled');
    expect(onClose).toHaveBeenCalled();
  });

  it('enrolls only the ticked students', async () => {
    mocks.enroll.mockResolvedValue({ enrolled: 1, reactivated: 1, alreadyEnrolled: 0 });
    const { user } = await openClass();

    await user.click(screen.getByRole('checkbox', { name: /Ada Student/ }));
    await user.click(screen.getByRole('checkbox', { name: /Drew Foster/ }));
    await user.click(screen.getByRole('button', { name: 'Enroll 2 students' }));

    expect(mocks.enroll).toHaveBeenCalledWith({
      deliveryId: 'delivery-1',
      body: { studentIds: ['bea', 'drew'] },
    });
  });

  it('ticks and unticks everyone at once', async () => {
    const { user } = await openClass();
    const all = screen.getByRole('checkbox', { name: '2 of 3 students selected' });

    await user.click(all);
    expect(screen.getByRole('button', { name: 'Enroll 3 students' })).toBeEnabled();
    await user.click(all);
    expect(screen.getByRole('button', { name: 'Enroll students' })).toBeDisabled();
  });
});
