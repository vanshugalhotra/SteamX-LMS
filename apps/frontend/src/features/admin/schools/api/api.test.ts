import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import { purgeSchool } from './api';

vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
});

describe('purgeSchool', () => {
  it('posts the exact school code and applies a timeout to the purge request', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    vi.mocked(apiFetch).mockResolvedValue({});

    await purgeSchool('school-1', 'GPS-12');

    expect(apiFetch).toHaveBeenCalledWith(
      '/schools/school-1/purge',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ confirmSchoolCode: 'GPS-12' }),
        skipForbiddenHandler: true,
      }),
    );
    const options = vi.mocked(apiFetch).mock.calls[0]?.[1];
    expect(options?.signal).toBeInstanceOf(AbortSignal);
    expect(timeout).toHaveBeenCalledWith(11 * 60_000);
    timeout.mockRestore();
  });
});
