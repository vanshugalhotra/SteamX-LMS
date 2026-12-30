import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import { findOverlappingTerm } from './api';

vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));

const mockedApiFetch = vi.mocked(apiFetch);

afterEach(() => {
  mockedApiFetch.mockReset();
});

describe('findOverlappingTerm', () => {
  const term = { id: 'term-1', startDate: '2026-12-05', endDate: '2027-03-25' };
  const pair = { schoolId: 'school-id', courseId: 'course-id' };

  it('finds a term that shares even one day', async () => {
    mockedApiFetch.mockResolvedValue({ items: [term] });

    expect(
      await findOverlappingTerm({ ...pair, startDate: '2027-03-25', endDate: '2027-06-30' }),
    ).toBe(term);
    expect(
      await findOverlappingTerm({ ...pair, startDate: '2027-03-26', endDate: '2027-06-30' }),
    ).toBeUndefined();
  });

  it('ignores the term being edited', async () => {
    mockedApiFetch.mockResolvedValue({ items: [term] });

    expect(
      await findOverlappingTerm({
        ...pair,
        startDate: '2026-12-05',
        endDate: '2027-06-30',
        exceptId: 'term-1',
      }),
    ).toBeUndefined();
  });
});
