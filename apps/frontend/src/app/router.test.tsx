import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { RouterProvider } from 'react-router';
import { expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';
import { queryClient } from '@/lib/query-client';
import { router } from './router';

vi.mock('@/features/auth/api/api', () => ({
  login: vi.fn(),
  logout: vi.fn(),
  changePassword: vi.fn(),
  fetchSession: () => Promise.resolve({ name: 'Alex', roleKey: 'admin', steamxId: 'ALEX' }),
}));

it('keeps the admin menu on an address that does not exist', async () => {
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await act(() => router.navigate(`${PATHS.admin.base}/nope`));

  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  expect(screen.getByRole('navigation', { name: 'Admin' })).toBeInTheDocument();
});
