import { expect, it } from 'vitest';
import { splitColumns } from './split-columns';

it('keeps every column, in order, with the rest in a last smaller part', () => {
  expect(splitColumns([1, 2, 3, 4, 5, 6, 7], 3)).toEqual([[1, 2, 3], [4, 5, 6], [7]]);
  expect(splitColumns([1, 2, 3], 3)).toEqual([[1, 2, 3]]);
  expect(splitColumns([], 3)).toEqual([]);
});
