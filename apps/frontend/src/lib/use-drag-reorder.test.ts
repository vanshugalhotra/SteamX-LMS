import { expect, it } from 'vitest';
import { getDropIndex } from './use-drag-reorder';

// A tall item between short ones, with 10px between them.
const slots = [
  { top: 0, height: 50 },
  { top: 60, height: 200 },
  { top: 270, height: 50 },
];

it('passes a neighbour only after covering half of it', () => {
  expect(getDropIndex(slots, 0, 109)).toBe(0);
  expect(getDropIndex(slots, 0, 111)).toBe(1);
  expect(getDropIndex(slots, 2, 161)).toBe(2);
  expect(getDropIndex(slots, 2, 159)).toBe(1);
});

it('reaches both ends of the list', () => {
  expect(getDropIndex(slots, 0, 270)).toBe(2);
  expect(getDropIndex(slots, 2, 0)).toBe(0);
  expect(getDropIndex(slots, 1, 120)).toBe(2);
});
