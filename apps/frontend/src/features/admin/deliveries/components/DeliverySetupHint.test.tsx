import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TestRouter } from '@/test/TestRouter';
import type { Delivery } from '../model/types';
import { DeliverySetupHint } from './DeliverySetupHint';

const newDelivery = {
  id: 'delivery-1',
  status: 'ACTIVE',
  subscriptionActive: true,
  activeTeachers: [],
  activeStudentCount: 0,
} as unknown as Delivery;
const withTeacher = { ...newDelivery, activeTeachers: [{ id: 'teacher-1', name: 'Ava Rivers' }] };

function renderHint(delivery: Delivery, tab: 'teachers' | 'students') {
  render(<DeliverySetupHint delivery={delivery} tab={tab} state={null} />, { wrapper: TestRouter });
}

describe('DeliverySetupHint', () => {
  it('leads from the first teacher to the students', () => {
    renderHint(withTeacher, 'teachers');
    expect(screen.getByRole('link', { name: 'Add students' })).toHaveAttribute(
      'href',
      '/steamx/admin/deliveries/delivery-1/students',
    );
  });

  it('warns on the students tab while there is no active teacher', () => {
    renderHint(newDelivery, 'students');
    expect(screen.getByRole('link', { name: 'Add a teacher' })).toHaveAttribute(
      'href',
      '/steamx/admin/deliveries/delivery-1/teachers',
    );
  });

  it('stays quiet when nobody can be added', () => {
    renderHint({ ...withTeacher, subscriptionActive: false }, 'teachers');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
