import { describe, expect, it } from 'vitest';
import { buildListSearchParams } from './search-params';

describe('buildListSearchParams', () => {
  it('always includes page and limit', () => {
    expect(buildListSearchParams(1, 20).toString()).toBe('page=1&limit=20');
  });

  it('skips empty strings', () => {
    expect(buildListSearchParams(1, 20, { q: '', status: 'ACTIVE' }).toString()).toBe(
      'page=1&limit=20&status=ACTIVE',
    );
  });

  it('skips undefined and null values', () => {
    expect(buildListSearchParams(2, 10, { q: undefined, sort: null }).toString()).toBe(
      'page=2&limit=10',
    );
  });
});
