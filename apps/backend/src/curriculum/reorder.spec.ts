import { describe, expect, it } from 'vitest';
import { isValidReorder } from './reorder.js';

describe('isValidReorder', () => {
  it.each([
    ['an empty parent', [], [], true],
    ['a missing ID', ['a'], ['a', 'b'], false],
    ['an extra ID', ['a', 'b'], ['a'], false],
    ['a duplicate ID', ['a', 'a'], ['a', 'b'], false],
    ['a reordered exact set', ['b', 'a'], ['a', 'b'], true],
  ])('validates %s', (_case, order, existing, expected) => {
    expect(isValidReorder(order, existing)).toBe(expected);
  });
});
