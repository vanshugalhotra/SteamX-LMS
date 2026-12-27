import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import { fetchDelivery } from '../api/api';
import type { Delivery } from '../model/types';
import { DeliveryManagementPage } from './DeliveryManagementPage';

vi.mock('../api/api', () => ({ fetchDelivery: vi.fn() }));
vi.mock('@/features/admin/schools/queries', () => ({ useSchool: () => ({ data: undefined }) }));
vi.mock('../components/DeliveryTeachersPanel', () => ({
  DeliveryTeachersPanel: () => <p>Teacher panel</p>,
}));

const delivery: Delivery = {
  id: 'delivery-id',
  schoolId: 'school-id',
  course: { id: 'course-id', title: 'Robotics' },
  label: 'Grade 5 Blue',
  academicYear: '2026-27',
  status: 'ACTIVE',
  displayName: 'Robotics - Grade 5 Blue - 2026-27',
  subscriptionActive: true,
  activeTeachers: [],
  activeStudentCount: 0,
  createdAt: '2026-11-18T00:00:00.000Z',
  updatedAt: '2026-11-18T00:00:00.000Z',
};

async function renderThenRefetchWith(error: ApiError) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [{ path: `${PATHS.admin.deliveries}/:id/:kind`, element: <DeliveryManagementPage /> }],
    { initialEntries: [PATHS.admin.deliveryTeachers(delivery.id)] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByText('Teacher panel');
  vi.mocked(fetchDelivery).mockRejectedValue(error);

  await act(() => queryClient.refetchQueries());
  // Query results reach the screen a tick later.
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
}

beforeEach(() => {
  vi.mocked(fetchDelivery).mockReset().mockResolvedValue(delivery);
});

describe('DeliveryManagementPage', () => {
  it('keeps the panel when a background refetch fails', async () => {
    await renderThenRefetchWith(new ApiError(500, 'Server error'));

    expect(screen.getByText('Teacher panel')).toBeInTheDocument();
  });

  it('shows not found when the delivery is gone on refetch', async () => {
    await renderThenRefetchWith(new ApiError(404, 'Not found'));

    expect(screen.getByText('Delivery not found')).toBeInTheDocument();
    expect(screen.queryByText('Teacher panel')).not.toBeInTheDocument();
  });
});
