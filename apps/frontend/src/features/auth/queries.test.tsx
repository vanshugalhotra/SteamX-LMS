import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import { login } from './api/api';
import { clearSession, sessionQueryOptions, useLogin, useLogout } from './queries';

vi.mock('./api/api', () => ({
  fetchSession: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(() => Promise.resolve()),
}));

it('removes answer drafts on logout, but not when the session only ended', async () => {
  const queryClient = new QueryClient();
  sessionStorage.setItem('assignment-draft:student-1', 'Half an answer');

  clearSession(queryClient);
  expect(sessionStorage).toHaveLength(1);

  const { result } = renderHook(() => useLogout(), {
    wrapper: ({ children }) => (
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      </MemoryRouter>
    ),
  });
  result.current.mutate();
  await waitFor(() => {
    expect(sessionStorage).toHaveLength(0);
  });
});

it('removes the previous user’s data when someone signs in', async () => {
  const queryClient = new QueryClient();
  const profile = {
    id: 'student-2',
    steamxId: 'NORTH-002',
    name: 'Second Student',
    roleKey: 'student',
    userType: 'STUDENT',
    schoolId: 'school-1',
    mustChangePassword: false,
  };
  vi.mocked(login).mockResolvedValue(profile);
  queryClient.setQueryData(['student-dashboard', 'recent-grades'], 'First student grades');

  const { result } = renderHook(() => useLogin(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
  result.current.mutate({ steamxId: 'NORTH-002', password: 'secret-pass' });

  await waitFor(() => {
    expect(queryClient.getQueryData(sessionQueryOptions.queryKey)).toEqual(profile);
  });
  expect(queryClient.getQueryData(['student-dashboard', 'recent-grades'])).toBeUndefined();
});
