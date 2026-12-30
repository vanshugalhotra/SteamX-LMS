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
