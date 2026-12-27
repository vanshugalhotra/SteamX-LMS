import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import { clearSession, useLogout } from './queries';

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
