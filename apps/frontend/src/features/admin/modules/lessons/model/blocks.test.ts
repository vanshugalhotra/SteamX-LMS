import { describe, expect, it } from 'vitest';
import {
  canDuplicateBlock,
  duplicateBlock,
  findIncompleteBlockIds,
  moveBlock,
  removeBlockWithLocation,
  reorderBlock,
  restoreRemovedBlock,
  setBlockField,
  summarizeBlockChanges,
} from './blocks';
import { LESSON_MAX_BLOCKS } from '../config/lessons.config';
import type { LessonContentBlock } from './types';

const b = (id: string) => ({ id, type: 'RICH_TEXT', content: {} }) as LessonContentBlock;
const ids = (list: LessonContentBlock[]) => list.map((x) => x.id);

it('moves a block by one position', () => {
  expect(ids(moveBlock([b('a'), b('b'), b('c')], 1, -1))).toEqual(['b', 'a', 'c']);
});

it('returns the same list at the edges', () => {
  const list = [b('a'), b('b')];
  expect(moveBlock(list, 0, -1)).toBe(list);
  expect(moveBlock(list, 1, 1)).toBe(list);
});

it('reorders blocks to an arbitrary position and ignores invalid positions', () => {
  const list = [b('a'), b('b'), b('c')];
  expect(ids(reorderBlock(list, 0, 2))).toEqual(['b', 'c', 'a']);
  expect(ids(reorderBlock(list, 2, 0))).toEqual(['c', 'a', 'b']);
  expect(reorderBlock(list, 1, 1)).toBe(list);
  expect(reorderBlock(list, -1, 1)).toBe(list);
});

it('finds asset blocks that have no asset yet', () => {
  const blocks = [
    b('a'),
    { ...b('b'), type: 'IMAGE' },
    { ...b('c'), type: 'PDF', assetId: 'asset-1' },
  ] as LessonContentBlock[];
  expect(findIncompleteBlockIds(blocks)).toEqual(['b']);
});

it('drops empty text fields', () => {
  const block = { ...b('a'), type: 'IMAGE', content: { alt: 'x' } } as LessonContentBlock;
  expect(setBlockField(block, 'alt', '').content).toEqual({});
  expect(setBlockField(block, 'caption', 'Hi').content).toEqual({ alt: 'x', caption: 'Hi' });
});

it('duplicates nested blocks with fresh ids', () => {
  const layout: LessonContentBlock = {
    id: 'layout',
    type: 'TWO_COLUMN',
    content: {},
    columns: [b('child'), null],
  };
  const copy = duplicateBlock(layout);
  expect(copy.id).not.toBe(layout.id);
  expect(copy.columns?.[0]?.id).not.toBe('child');
  expect(copy.columns?.[1]).toBeNull();
});

it("counts a layout's children when checking whether it can be duplicated", () => {
  const layout: LessonContentBlock = {
    id: 'layout',
    type: 'TWO_COLUMN',
    content: {},
    columns: [b('left'), b('right')],
  };
  const filler = Array.from({ length: LESSON_MAX_BLOCKS - 4 }, (_, index) =>
    b(`f${String(index)}`),
  );
  // 96 + 3 blocks = 99, so a copy of the 3-block layout would reach 102.
  expect(canDuplicateBlock([...filler, layout], layout)).toBe(false);
  expect(canDuplicateBlock([...filler.slice(3), layout], layout)).toBe(true);
  expect(canDuplicateBlock([layout], b('x'))).toBe(true);
});

it('restores a removed column block to its original empty slot', () => {
  const layout: LessonContentBlock = {
    id: 'layout',
    type: 'TWO_COLUMN',
    content: {},
    columns: [b('child'), null],
  };
  const removed = removeBlockWithLocation([layout], 'child');
  expect(removed.blocks[0].columns).toEqual([null, null]);
  if (!removed.removed) throw new Error('Expected the target block to be removed.');
  expect(restoreRemovedBlock(removed.blocks, removed.removed)[0].columns?.[0]?.id).toBe('child');
});

describe('summarizeBlockChanges', () => {
  const block = (id: string, text = ''): LessonContentBlock => ({
    id,
    type: 'ACCORDION',
    content: { title: text },
  });

  it('counts edited, added, removed and reordered blocks', () => {
    const saved = [block('a'), block('b'), block('c')];
    expect(summarizeBlockChanges(saved, saved).total).toBe(0);
    const changed = summarizeBlockChanges([saved[0], saved[2], block('d')], saved);
    expect(changed.removedCount).toBe(1);
    expect(changed.addedIds.has('b')).toBe(true);
    const edited = summarizeBlockChanges(saved, [block('a', 'x'), saved[1], saved[2]]);
    expect([...edited.editedIds]).toEqual(['a']);
    expect(summarizeBlockChanges(saved, [saved[1], saved[0], saved[2]]).reordered).toBe(true);
  });
});
