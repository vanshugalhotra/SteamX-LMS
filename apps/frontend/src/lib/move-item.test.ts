import { expect, it } from 'vitest';
import { moveItem } from './move-item';

it('moves an item to the target index in both directions', () => {
  const items = ['a', 'b', 'c'];
  expect(moveItem(items, 0, 2)).toEqual(['b', 'c', 'a']);
  expect(moveItem(items, 2, 0)).toEqual(['c', 'a', 'b']);
  expect(moveItem(items, 1, 0)).toEqual(['b', 'a', 'c']);
});

it('returns the same array when the move is not possible', () => {
  const items = ['a', 'b'];
  expect(moveItem(items, 1, 1)).toBe(items);
  expect(moveItem(items, 0, -1)).toBe(items);
  expect(moveItem(items, 1, 2)).toBe(items);
});
