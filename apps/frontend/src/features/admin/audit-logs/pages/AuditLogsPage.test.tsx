import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import { AuditLogsPage } from './AuditLogsPage';

vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));

const TEACHER_ID = '11111111-1111-4111-8111-111111111111';

/** The filters of the newest request for the list itself, which unlike the counts asks for 20. */
function lastListRequest() {
  const urls = vi.mocked(apiFetch).mock.calls.map(([url]) => url);
  const url = urls.findLast((item) => item.startsWith('/audit-logs?') && item.includes('limit=20'));
  const sent = new URLSearchParams(url?.split('?')[1]);
  return { actorId: sent.get('actorId'), actorRole: sent.get('actorRole') };
}

it('shows changes by a role or by one person, and never mixes the two', async () => {
  vi.mocked(apiFetch).mockImplementation((url) => {
    const items =
      url.startsWith('/users?') && url.includes('role=teacher')
        ? [{ id: TEACHER_ID, name: 'Asha', steamxId: 'T-1' }]
        : [];
    return Promise.resolve({ items, total: items.length, page: 1, limit: 20, totalPages: 1 });
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <AuditLogsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const filter = screen.getByRole('combobox', { name: 'Filter by who made the change' });

  fireEvent.click(filter);
  fireEvent.mouseDown(await screen.findByRole('option', { name: 'All admins' }));
  await waitFor(() => {
    expect(lastListRequest()).toEqual({ actorId: null, actorRole: 'admin' });
  });

  fireEvent.click(filter);
  // People load only once a name is typed.
  expect(within(screen.getByRole('listbox')).getAllByRole('option')).toHaveLength(2);
  expect(vi.mocked(apiFetch).mock.calls.some(([url]) => url.startsWith('/users?'))).toBe(false);
  fireEvent.change(filter, { target: { value: 'ash' } });
  fireEvent.mouseDown(await screen.findByRole('option', { name: /Asha/ }));
  await waitFor(() => {
    expect(lastListRequest()).toEqual({ actorId: TEACHER_ID, actorRole: null });
  });
  expect(filter).toHaveProperty('value', 'Asha');
});
