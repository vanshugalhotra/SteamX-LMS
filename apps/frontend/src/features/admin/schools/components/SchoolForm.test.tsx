import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestRouter } from '@/test/TestRouter';
import type { School } from '../model/types';

const { createSchoolMock, updateSchoolMock, updateSchoolStatusMock } = vi.hoisted(() => ({
  createSchoolMock: vi.fn(),
  updateSchoolMock: vi.fn(),
  updateSchoolStatusMock: vi.fn(),
}));

vi.mock('../queries', () => ({
  useCreateSchool: () => ({ mutateAsync: createSchoolMock, isPending: false }),
  useUpdateSchool: () => ({ mutateAsync: updateSchoolMock, isPending: false }),
  useUpdateSchoolStatus: () => ({ mutateAsync: updateSchoolStatusMock, isPending: false }),
}));
vi.mock('./SchoolDirectory', () => ({
  SchoolDirectory: () => <section aria-label="School Directory" />,
}));

import { SchoolForm } from './SchoolForm';

describe('SchoolForm', () => {
  beforeEach(() => {
    createSchoolMock.mockReset();
    updateSchoolMock.mockReset();
    updateSchoolStatusMock.mockReset();
  });

  it('updates the live preview from current fields without inventing create status', async () => {
    const user = userEvent.setup();

    render(
      <TestRouter>
        <SchoolForm onDone={vi.fn()} onCancel={vi.fn()} />
      </TestRouter>,
    );

    expect(screen.getByText('Your new school')).toBeInTheDocument();
    const form = screen.getByRole('textbox', { name: /School name/ }).closest('form');
    expect(form?.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(form?.firstElementChild?.firstElementChild).toHaveClass('bg-primary');
    expect(screen.getByText('0 of 6 required fields filled')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Required fields completed' })).toHaveAttribute(
      'aria-valuenow',
      '0',
    );
    expect(screen.queryByRole('region', { name: 'School Directory' })).not.toBeInTheDocument();
    expect(screen.queryByText('Active', { selector: 'span' })).not.toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: /School name/ }), 'River Valley School');
    await user.type(screen.getByRole('textbox', { name: /School code/ }), 'RVS');

    expect(screen.getByText('River Valley School')).toBeInTheDocument();
    expect(screen.getByText('RVS · City, State')).toBeInTheDocument();
    expect(screen.getByText('2 of 6 required fields filled')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Required fields completed' })).toHaveAttribute(
      'aria-valuenow',
      '2',
    );
  });

  it('counts only the five editable required fields in the edit preview', () => {
    const school: School = {
      id: 'school-1',
      code: 'RVS',
      name: 'River Valley School',
      streetAddress: null,
      city: '',
      state: 'Rajasthan',
      postalCode: '302001',
      country: 'India',
      contactName: null,
      contactEmail: null,
      contactPhone: null,
      status: 'ACTIVE',
      createdAt: '2026-10-01T00:00:00.000Z',
      updatedAt: '2026-10-01T00:00:00.000Z',
    };

    render(
      <TestRouter>
        <SchoolForm school={school} onDone={vi.fn()} onCancel={vi.fn()} />
      </TestRouter>,
    );

    const form = screen.getByRole('textbox', { name: /School name/ }).closest('form');
    expect(form?.firstElementChild?.firstElementChild).toHaveClass('bg-primary');
    expect(screen.getByText('4 of 5 required fields filled')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Required fields completed' })).toHaveAttribute(
      'aria-valuemax',
      '5',
    );
    expect(screen.getByRole('progressbar', { name: 'Required fields completed' })).toHaveAttribute(
      'aria-valuenow',
      '4',
    );
  });
});
