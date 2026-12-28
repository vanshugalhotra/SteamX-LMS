import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestRouter } from '@/test/TestRouter';
import { ApiError } from '@/lib/api-client';
import type { School } from '../model/types';

const {
  createSchoolMock,
  updateSchoolMock,
  updateSchoolStatusMock,
  fetchUsersMock,
  fetchSubscriptionsMock,
  fetchDeliveriesMock,
} = vi.hoisted(() => ({
  fetchUsersMock: vi.fn(),
  fetchSubscriptionsMock: vi.fn(),
  fetchDeliveriesMock: vi.fn(),
  createSchoolMock: vi.fn(),
  updateSchoolMock: vi.fn(),
  updateSchoolStatusMock: vi.fn(),
}));

vi.mock('../queries', () => ({
  useCreateSchool: () => ({ mutateAsync: createSchoolMock, isPending: false }),
  useUpdateSchool: () => ({ mutateAsync: updateSchoolMock, isPending: false }),
  useUpdateSchoolStatus: () => ({ mutateAsync: updateSchoolStatusMock, isPending: false }),
}));
vi.mock('@/features/admin/users/api/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetchUsers: fetchUsersMock,
}));
vi.mock('@/features/admin/subscriptions/api/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetchSubscriptions: fetchSubscriptionsMock,
}));
vi.mock('@/features/deliveries/api/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetchDeliveries: fetchDeliveriesMock,
}));
vi.mock('./SchoolDirectory', () => ({
  SchoolDirectory: () => <section aria-label="School Directory" />,
}));

import { SchoolForm } from './SchoolForm';

const savedSchool: School = {
  id: 'school-1',
  code: 'RVS',
  name: 'River Valley School',
  streetAddress: null,
  city: 'Jaipur',
  state: 'Rajasthan',
  postalCode: '302001',
  country: 'India',
  contactName: null,
  contactEmail: null,
  contactPhone: 'ask the office',
  status: 'ACTIVE',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

function renderEditForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const form = (school: School) => (
    <QueryClientProvider client={client}>
      <TestRouter>
        <SchoolForm school={school} onCancel={vi.fn()} />
      </TestRouter>
    </QueryClientProvider>
  );
  const view = render(form(savedSchool));
  /** As when the school query refetches. */
  return {
    refetched: (changes: Partial<School>) => {
      view.rerender(form({ ...savedSchool, ...changes }));
    },
  };
}

describe('SchoolForm', () => {
  beforeEach(() => {
    createSchoolMock.mockReset();
    updateSchoolMock.mockReset();
    updateSchoolStatusMock.mockReset();
    fetchUsersMock.mockReset().mockResolvedValue({ items: [], total: 42 });
    fetchSubscriptionsMock.mockReset().mockResolvedValue({ items: [], total: 2 });
    fetchDeliveriesMock.mockReset().mockResolvedValue({ items: [], total: 3 });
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
    expect(form?.firstElementChild).toHaveClass('bg-logo-spectrum');
    expect(screen.getByText('0 of 6 required fields filled')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Required fields completed' })).toHaveAttribute(
      'aria-valuenow',
      '0',
    );
    expect(screen.queryByRole('region', { name: 'School Directory' })).not.toBeInTheDocument();
    expect(screen.queryByText('Active', { selector: 'span' })).not.toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: /School name/ }), 'River Valley School');
    await user.type(screen.getByRole('textbox', { name: /School code/ }), 'rvs');

    expect(screen.getByRole('textbox', { name: /School code/ })).toHaveValue('RVS');
    expect(screen.getByText('19 / 120')).toBeInTheDocument();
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
    expect(form?.firstElementChild).toHaveClass('bg-logo-spectrum');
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

  it('keeps the cursor in place while upper-casing the code', async () => {
    const user = userEvent.setup();
    render(
      <TestRouter>
        <SchoolForm onDone={vi.fn()} onCancel={vi.fn()} />
      </TestRouter>,
    );

    const code = screen.getByRole<HTMLInputElement>('textbox', { name: /School code/ });
    await user.type(code, 'ad');
    await user.type(code, 'bc', { initialSelectionStart: 1, initialSelectionEnd: 1 });

    expect(code).toHaveValue('ABCD');
  });

  it('checks the phone only when it was changed', async () => {
    const user = userEvent.setup();
    updateSchoolMock.mockResolvedValue(savedSchool);
    renderEditForm();
    const save = screen.getByRole('button', { name: 'Save changes' });

    await user.type(screen.getByRole('textbox', { name: /City/ }), ' City');
    await user.click(save);
    await waitFor(() => {
      expect(updateSchoolMock).toHaveBeenCalledOnce();
    });

    await user.type(screen.getByRole('textbox', { name: /Contact phone/ }), ' today');
    await user.click(save);
    expect(await screen.findByText('Use only digits, spaces and + - ( )')).toBeInTheDocument();
    expect(updateSchoolMock).toHaveBeenCalledOnce();
  });

  it('shows the impact before deactivating and saves nothing on cancel', async () => {
    const user = userEvent.setup();
    renderEditForm();

    await user.click(screen.getByText('Inactive'));
    expect(fetchUsersMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    const dialog = await screen.findByRole('dialog', { name: 'Deactivate River Valley School?' });
    expect(await within(dialog).findByText('42')).toBeInTheDocument();
    expect(fetchUsersMock).toHaveBeenCalledWith(
      expect.objectContaining({ schoolId: 'school-1', status: 'ACTIVE', limit: 1 }),
    );

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(updateSchoolMock).not.toHaveBeenCalled();
    expect(updateSchoolStatusMock).not.toHaveBeenCalled();
  });

  it('still allows deactivation when a count fails to load', async () => {
    const user = userEvent.setup();
    fetchUsersMock.mockRejectedValue(new ApiError(500, 'x'));
    updateSchoolMock.mockResolvedValue(savedSchool);
    updateSchoolStatusMock.mockResolvedValue(savedSchool);
    renderEditForm();

    await user.click(screen.getByText('Inactive'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    const dialog = await screen.findByRole('dialog', { name: 'Deactivate River Valley School?' });
    expect(await within(dialog).findByText('Active deliveries')).toBeInTheDocument();
    expect(within(dialog).queryByText('Active users')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Save and deactivate' }));

    await waitFor(() => {
      expect(updateSchoolStatusMock).toHaveBeenCalledWith({ id: 'school-1', status: 'INACTIVE' });
    });
  });

  it('does not reactivate a school that was deactivated elsewhere', async () => {
    const user = userEvent.setup();
    const deactivated: School = { ...savedSchool, status: 'INACTIVE' };
    updateSchoolMock.mockResolvedValue(deactivated);
    const { refetched } = renderEditForm();
    const save = screen.getByRole('button', { name: 'Save changes' });

    await user.type(screen.getByRole('textbox', { name: /City/ }), ' City');
    await user.click(save);
    await waitFor(() => {
      expect(updateSchoolMock).toHaveBeenCalledOnce();
    });
    refetched({ status: 'INACTIVE' });

    expect(screen.getByRole('radio', { name: 'Inactive' })).toBeChecked();
    await user.type(screen.getByRole('textbox', { name: /State/ }), ' State');
    await user.click(save);
    await waitFor(() => {
      expect(updateSchoolMock).toHaveBeenCalledTimes(2);
    });
    expect(updateSchoolStatusMock).not.toHaveBeenCalled();
  });

  it('keeps edited fields over newer data and sends only those', async () => {
    const user = userEvent.setup();
    updateSchoolMock.mockResolvedValue(savedSchool);
    const { refetched } = renderEditForm();
    const city = screen.getByRole('textbox', { name: /City/ });

    await user.clear(city);
    await user.type(city, 'Kota');
    refetched({ city: 'Ajmer', contactEmail: 'new@rvs.edu' });

    expect(city).toHaveValue('Kota');
    expect(screen.getByRole('textbox', { name: /Contact email/ })).toHaveValue('new@rvs.edu');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(updateSchoolMock).toHaveBeenCalledWith({ id: 'school-1', body: { city: 'Kota' } });
    });
  });

  it('asks before activating a school again', async () => {
    const user = userEvent.setup();
    updateSchoolStatusMock.mockResolvedValue(savedSchool);
    const { refetched } = renderEditForm();
    refetched({ status: 'INACTIVE' });

    await user.click(screen.getByText('Active'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Activate River Valley School?' });
    expect(updateSchoolStatusMock).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Save and activate' }));

    await waitFor(() => {
      expect(updateSchoolStatusMock).toHaveBeenCalledWith({ id: 'school-1', status: 'ACTIVE' });
    });
  });

  it('moves the focus to a field the server refused', async () => {
    const user = userEvent.setup();
    updateSchoolMock.mockRejectedValue(
      new ApiError(400, 'Invalid', {
        code: 'VALIDATION_ERROR',
        details: [{ field: 'city', errors: ['Unknown city.'] }],
      }),
    );
    renderEditForm();

    await user.type(screen.getByRole('textbox', { name: /State/ }), ' State');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Unknown city.')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: /City/ })).toHaveFocus();
    });
  });

  it('skips the details update when only the status changed', async () => {
    const user = userEvent.setup();
    updateSchoolStatusMock.mockResolvedValue(savedSchool);
    renderEditForm();

    await user.click(screen.getByText('Inactive'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Deactivate River Valley School?' });
    await user.click(within(dialog).getByRole('button', { name: 'Save and deactivate' }));

    await waitFor(() => {
      expect(updateSchoolStatusMock).toHaveBeenCalledWith({ id: 'school-1', status: 'INACTIVE' });
    });
    expect(updateSchoolMock).not.toHaveBeenCalled();
  });
});
