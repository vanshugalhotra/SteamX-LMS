import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import { fetchEnrollableStudents } from './api';

vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));
const mockedApiFetch = vi.mocked(apiFetch);

beforeEach(() => mockedApiFetch.mockReset());

describe('fetchEnrollableStudents', () => {
  it('omits q when the search is blank', async () => {
    await fetchEnrollableStudents('d1', '  ');
    expect(mockedApiFetch).toHaveBeenCalledWith(
      '/deliveries/d1/enrollable-students?page=1&limit=20',
    );
  });

  it('sends the trimmed text as q, not search', async () => {
    await fetchEnrollableStudents('d1', ' sam ');
    const url = mockedApiFetch.mock.calls[0]?.[0] ?? '';
    expect(url).toBe('/deliveries/d1/enrollable-students?page=1&limit=20&q=sam');
    expect(url).not.toContain('search=');
  });
});
