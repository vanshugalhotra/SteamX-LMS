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

  it('keeps the order of the filters', () => {
    expect(buildListSearchParams(3, 5, { b: '2', a: '1', c: '3' }).toString()).toBe(
      'page=3&limit=5&b=2&a=1&c=3',
    );
  });
});
