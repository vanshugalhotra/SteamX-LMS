import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { RouterProvider } from 'react-router';
import { expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';
import { queryClient } from '@/lib/query-client';
import { router } from './router';

const { fetchSession } = vi.hoisted(() => ({ fetchSession: vi.fn() }));
vi.mock('@/features/auth/api/api', () => ({
  login: vi.fn(),
  logout: vi.fn(),
  changePassword: vi.fn(),
  fetchSession,
}));

vi.mock('@/features/student/api/api', () => ({
  fetchStudentDashboardCourses: () => Promise.resolve([]),
  fetchStudentDashboardAssignments: () => Promise.resolve({ total: 0, items: [] }),
}));

it.each([
  { roleKey: 'admin', menu: 'Admin', base: PATHS.admin.base },
  { roleKey: 'student', menu: 'Student', base: PATHS.student.base },
])('keeps the $roleKey menu on an address that does not exist', async ({ roleKey, menu, base }) => {
  queryClient.clear();
  fetchSession.mockResolvedValue({ name: 'Alex', roleKey, steamxId: 'ALEX' });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await act(() => router.navigate(`${base}/nope`));

  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  expect(screen.getByRole('navigation', { name: menu })).toBeInTheDocument();
});
