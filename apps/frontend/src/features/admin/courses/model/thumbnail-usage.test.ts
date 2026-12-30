import { describe, expect, it } from 'vitest';
import type { Course } from './types';
import { countThumbnailUsage, leastUsedThumbnail } from './thumbnail-usage';

function course(id: string, key: string | null, status: Course['status'] = 'ACTIVE'): Course {
  return {
    id,
    title: id,
    description: null,
    thumbnail: { key },
    status,
    createdAt: '2026-11-02T00:00:00.000Z',
    updatedAt: '2026-11-02T00:00:00.000Z',
  };
}

describe('thumbnail usage', () => {
  it('counts other courses that are not archived', () => {
    const usage = countThumbnailUsage(
      [
        course('a', 'robot'),
        course('b', 'robot', 'DRAFT'),
        course('c', 'rocket', 'ARCHIVED'),
        course('edited', 'flask'),
      ],
      'edited',
    );
    expect(usage).toMatchObject({ robot: 2, rocket: 0, flask: 0 });
  });

  it('counts the default thumbnail of a course without one, or with an unknown one', () => {
    for (const key of [null, 'from-a-newer-version']) {
      const counts = Object.values(countThumbnailUsage([course('a', key)]));
      expect(counts.reduce((total, count) => total + count, 0)).toBe(1);
    }
  });

  it('suggests the first thumbnail with the fewest courses', () => {
    expect(leastUsedThumbnail(countThumbnailUsage([]))).toBe('robot');
    expect(
      leastUsedThumbnail(countThumbnailUsage([course('a', 'robot'), course('b', 'rocket')])),
    ).toBe('flask');
  });
});
