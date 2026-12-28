import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { fetchDeliveries } from '@/features/deliveries/api/api';
import type { Delivery } from '../model/types';
import { PATHS } from '@/lib/paths';
import { DeliveriesPage } from './DeliveriesPage';

vi.mock('../api/api', () => ({
  createDelivery: vi.fn(),
  deleteDelivery: vi.fn(),
  fetchDelivery: vi.fn(),
  updateDeliveryLabel: vi.fn(),
  updateDeliveryStatus: vi.fn(),
}));

vi.mock('@/features/deliveries/api/api', () => ({ fetchDeliveries: vi.fn() }));

vi.mock('@/features/admin/courses/queries', () => ({
  useCourses: () => ({
    data: { items: [{ id: '22222222-2222-4222-8222-222222222222', title: 'Robotics' }] },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

vi.mock('@/features/admin/schools/queries', () => ({
  useAnySchoolSearch: () => ({
    options: [{ value: '11111111-1111-4111-8111-111111111111', label: 'North School' }],
    isPending: false,
    isError: false,
  }),
  useSchoolNames: () => new Map([['11111111-1111-4111-8111-111111111111', 'North School']]),
}));

const mockedFetchDeliveries = vi.mocked(fetchDeliveries);
const delivery: Delivery = {
  id: 'delivery-1',
  schoolId: '11111111-1111-4111-8111-111111111111',
  course: { id: '22222222-2222-4222-8222-222222222222', title: 'Robotics' },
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

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <TestRouter>
      <QueryClientProvider client={queryClient}>
        <DeliveriesPage />
      </QueryClientProvider>
    </TestRouter>,
  );
  return queryClient;
}

beforeEach(() => {
  mockedFetchDeliveries.mockReset();
  mockedFetchDeliveries.mockResolvedValue({
    items: [delivery],
    page: 1,
    limit: 20,
    total: 1,
  });
});

describe('DeliveriesPage', () => {
  it('links to the dedicated delivery creation page with the brand button style', () => {
    renderPage();

    const createLink = screen.getByRole('link', { name: 'Create delivery' });
    expect(createLink).toHaveAttribute('href', PATHS.admin.deliveryNew);
    expect(createLink).toHaveClass('bg-secondary', 'text-secondary-foreground');
  });

  it('combines status, course, and school filters', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByText('Grade 5 Blue · 2026-27');
    expect(mockedFetchDeliveries).toHaveBeenNthCalledWith(1, {
      page: 1,
      limit: 21,
      q: '',
      schoolId: undefined,
      courseId: undefined,
      academicYear: undefined,
      status: undefined,
      sort: 'created',
    });
    await user.click(screen.getByRole('button', { name: 'Inactive' }));
    await user.click(screen.getByRole('button', { name: 'Robotics' }));

    const school = screen.getByRole('combobox', { name: 'Filter by school' });
    await user.click(school);
    await user.click(await screen.findByRole('option', { name: 'North School' }));

    await waitFor(() => {
      expect(mockedFetchDeliveries).toHaveBeenLastCalledWith({
        page: 1,
        limit: 21,
        q: '',
        schoolId: '11111111-1111-4111-8111-111111111111',
        courseId: '22222222-2222-4222-8222-222222222222',
        academicYear: undefined,
        status: 'INACTIVE',
        sort: 'created',
      });
    });
    expect(screen.getByRole('link', { name: 'Create delivery' })).toHaveAttribute(
      'href',
      `${PATHS.admin.deliveryNew}?schoolId=${delivery.schoolId}&courseId=${delivery.course.id}`,
    );
  });

  it('sends the search text and treats it as a filter', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Grade 5 Blue · 2026-27');
    mockedFetchDeliveries.mockResolvedValue({ items: [], page: 1, limit: 21, total: 0 });

    await user.type(screen.getByRole('searchbox', { name: 'Search deliveries' }), 'blue');

    expect(await screen.findByText('No deliveries match your filters')).toBeInTheDocument();
    expect(mockedFetchDeliveries).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'blue' }));
  });

  it('keeps the list and an open dialog when a background refetch fails', async () => {
    const user = userEvent.setup();
    const queryClient = renderPage();
    await screen.findByText('Grade 5 Blue · 2026-27');
    await user.click(screen.getByRole('button', { name: `Actions for ${delivery.displayName}` }));
    await user.click(await screen.findByRole('menuitem', { name: 'Rename' }));
    mockedFetchDeliveries.mockRejectedValue(new ApiError(500, 'Server error'));

    await act(() => queryClient.refetchQueries());
    // Query results reach the screen a tick later.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    expect(screen.getByRole('textbox', { name: 'Name *' })).toBeInTheDocument();
    expect(screen.getByText('Grade 5 Blue · 2026-27')).toBeInTheDocument();
  });
});
