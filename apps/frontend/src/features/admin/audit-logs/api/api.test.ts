import { beforeEach, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import { fetchAuditLogs } from './api';

vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));

beforeEach(() => {
  vi.mocked(apiFetch).mockClear();
});

it('includes the whole last day, in the time zone of the admin', async () => {
  await fetchAuditLogs({ page: 1, limit: 20, q: '', fromDay: '2026-12-30', toDay: '2026-12-31' });

  const url = vi.mocked(apiFetch).mock.calls[0][0];
  const sent = new URLSearchParams(url.split('?')[1]);
  expect(sent.get('from')).toBe(new Date(2026, 11, 30).toISOString());
  expect(sent.get('to')).toBe(new Date(2027, 0, 1).toISOString());
});

it('asks only for changes by the chosen person and role', async () => {
  await fetchAuditLogs({ page: 1, limit: 20, q: '', actorId: 'person-1', actorRole: 'teacher' });

  const url = vi.mocked(apiFetch).mock.calls[0][0];
  const sent = new URLSearchParams(url.split('?')[1]);
  expect(sent.get('actorId')).toBe('person-1');
  expect(sent.get('actorRole')).toBe('teacher');
});
