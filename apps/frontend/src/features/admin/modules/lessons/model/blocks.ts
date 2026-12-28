import type { AssetType } from '../../../assets/model/types';
import type { LessonIconName } from '@/components/lesson-content/lesson-icons';
import type { JSONContent } from '@tiptap/react';
import type { LessonContentBlock } from './types';
import { ACCORDION_TITLE_MAX_LENGTH, LESSON_MAX_BLOCKS } from '../config/lessons.config';
import {
  ACCORDION_VARIANTS,
  COLUMN_GAPS,
  COLUMN_SPLITS,
  MEDIA_SIZES,
  PDF_DISPLAYS,
} from '@/components/lesson-content/content-options';

type BlockType = LessonContentBlock['type'];

export type BlockContentField =
  'alt' | 'caption' | 'size' | 'gap' | 'split' | 'variant' | 'display';

export interface RemovedBlock {
  block: LessonContentBlock;
  index: number;
  parentId?: string;
  column?: 0 | 1;
}

export { ACCORDION_VARIANTS, COLUMN_GAPS, COLUMN_SPLITS, MEDIA_SIZES, PDF_DISPLAYS };

export interface BlockMeta {
  label: string;
  icon: LessonIconName;
  create?: () => LessonContentBlock;
  /** Asset-backed blocks only: the asset type the picker is filtered by. */
  assetType?: AssetType;
  /** Optional text fields stored in `content` (the backend trims and omits empty ones). */
  fields?: { key: BlockContentField; label: string }[];
}

const EMPTY_DOC: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };

function isJSONContent(value: unknown): value is JSONContent {
  return typeof value === 'object' && value !== null && 'type' in value;
}

export function getRichTextDocument(value: unknown): JSONContent {
  return isJSONContent(value) ? value : EMPTY_DOC;
}

const CAPTION = { key: 'caption', label: 'Caption (optional)' } as const;

/** Default label for a new hint block, so students see a sensible button right away. */
export const HINT_DEFAULT_LABEL = 'Show hint';

const newAssetBlock = (type: BlockType) => (): LessonContentBlock => ({
  id: crypto.randomUUID(),
  type,
  content: {},
});

export const BLOCK_META: Partial<Record<BlockType, BlockMeta>> = {
  RICH_TEXT: {
    label: 'Rich text',
    icon: 'text',
    create: newRichTextBlock,
  },
  IMAGE: {
    label: 'Image',
    icon: 'image',
    create: newAssetBlock('IMAGE'),
    assetType: 'IMAGE',
    fields: [{ key: 'alt', label: 'Alt text' }, CAPTION],
  },
  VIDEO: {
    label: 'Video',
    icon: 'video',
    create: newAssetBlock('VIDEO'),
    assetType: 'VIDEO',
    fields: [CAPTION],
  },
  ACCORDION: {
    label: 'Accordion',
    icon: 'accordion',
    create: newAccordionBlock,
  },
  TWO_COLUMN: {
    label: 'Two columns',
    icon: 'columns',
    create: newTwoColumnBlock,
  },
  PDF: {
    label: 'PDF',
    icon: 'pdf',
    // New PDFs start as a compact card so a long handout doesn't push the lesson down.
    create: () => ({ ...newAssetBlock('PDF')(), content: { display: 'card' } }),
    assetType: 'PDF',
    fields: [CAPTION],
  },
};

/** DOM id of a block card, used by the outline, the issue banner and focus after adding. */
export const blockAnchorId = (id: string) => `lesson-block-${id}`;

/** Where the focus goes in a new block, so the author can start straight away. */
export const BLOCK_FOCUS_TARGET = '.ProseMirror[contenteditable="true"], input, .le-ph button';

export const getBlockLabel = (type: BlockType) =>
  BLOCK_META[type]?.label ??
  type
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());

export function getRichTextDoc(block: LessonContentBlock): JSONContent {
  return getRichTextDocument(block.content.doc);
}

export function newRichTextBlock(): LessonContentBlock {
  return {
    id: crypto.randomUUID(),
    type: 'RICH_TEXT',
    content: { format: 'tiptap', doc: EMPTY_DOC },
  };
}

export function newAccordionBlock(): LessonContentBlock {
  return {
    id: crypto.randomUUID(),
    type: 'ACCORDION',
    content: { title: '', body: { format: 'tiptap', doc: EMPTY_DOC } },
  };
}

export function newHintBlock(): LessonContentBlock {
  const block = newAccordionBlock();
  return { ...block, content: { ...block.content, title: HINT_DEFAULT_LABEL, variant: 'hint' } };
}

export function newTwoColumnBlock(): LessonContentBlock {
  return {
    id: crypto.randomUUID(),
    type: 'TWO_COLUMN',
    content: {},
    columns: [null, null],
  };
}

export function insertBlock(
  blocks: LessonContentBlock[],
  block: LessonContentBlock,
  index = blocks.length,
) {
  return [...blocks.slice(0, index), block, ...blocks.slice(index)];
}

export const isAssetBlock = (block: LessonContentBlock) =>
  BLOCK_META[block.type]?.assetType !== undefined;

export const findIncompleteBlockIds = (blocks: LessonContentBlock[]) =>
  visitBlocks(blocks)
    .filter((block) => isAssetBlock(block) && !block.assetId)
    .map((block) => block.id);

export function findInvalidAccordionIds(blocks: LessonContentBlock[]) {
  return visitBlocks(blocks)
    .filter((block) => {
      if (block.type !== 'ACCORDION') return false;
      const title = block.content.title;
      return (
        typeof title !== 'string' ||
        !title.trim() ||
        title.trim().length > ACCORDION_TITLE_MAX_LENGTH
      );
    })
    .map((block) => block.id);
}

export function countBlocks(blocks: LessonContentBlock[]): number {
  return visitBlocks(blocks).length;
}

export function updateBlockById(
  blocks: LessonContentBlock[],
  id: string,
  update: (block: LessonContentBlock) => LessonContentBlock,
): LessonContentBlock[] {
  const next = blocks.map((block) => {
    return updateNestedBlock(block, id, update);
  });
  return next.every((block, index) => block === blocks[index]) ? blocks : next;
}

function updateNestedBlock(
  block: LessonContentBlock,
  id: string,
  update: (block: LessonContentBlock) => LessonContentBlock,
): LessonContentBlock {
  let updated = block.id === id ? update(block) : block;
  if (!Array.isArray(updated.columns)) return updated;

  const [first, second] = updated.columns;
  const nextFirst = first ? updateNestedBlock(first, id, update) : null;
  const nextSecond = second ? updateNestedBlock(second, id, update) : null;
  if (nextFirst === first && nextSecond === second) return updated;
  updated = { ...updated, columns: [nextFirst, nextSecond] };
  return updated;
}

export function removeBlockById(blocks: LessonContentBlock[], id: string): LessonContentBlock[] {
  const next = blocks.flatMap((block) => {
    const updated = removeNestedBlock(block, id);
    return updated ? [updated] : [];
  });
  return next.length === blocks.length && next.every((block, index) => block === blocks[index])
    ? blocks
    : next;
}

export function removeBlockWithLocation(
  blocks: LessonContentBlock[],
  id: string,
): { blocks: LessonContentBlock[]; removed?: RemovedBlock } {
  const removed = findBlockLocation(blocks, id);
  return removed ? { blocks: removeBlockById(blocks, id), removed } : { blocks };
}

function findBlockLocation(
  blocks: LessonContentBlock[],
  id: string,
  parentId?: string,
  column?: 0 | 1,
): RemovedBlock | undefined {
  for (const [index, block] of blocks.entries()) {
    if (block.id === id) return { block, index, parentId, column };
    if (!block.columns) continue;
    for (const childColumn of [0, 1] as const) {
      const child = block.columns[childColumn];
      if (!child) continue;
      const found = findBlockLocation([child], id, block.id, childColumn);
      if (found) return found;
    }
  }
  return undefined;
}

export function restoreRemovedBlock(
  blocks: LessonContentBlock[],
  removed: RemovedBlock,
): LessonContentBlock[] {
  if (removed.parentId === undefined) {
    return insertBlock(blocks, removed.block, Math.min(removed.index, blocks.length));
  }
  const next = updateBlockById(blocks, removed.parentId, (parent) => {
    if (!parent.columns || removed.column === undefined || parent.columns[removed.column]) {
      return parent;
    }
    const columns: [LessonContentBlock | null, LessonContentBlock | null] = [...parent.columns];
    columns[removed.column] = removed.block;
    return { ...parent, columns };
  });
  return next === blocks ? blocks : next;
}

/** A two-column block copies its children too, so the whole copy counts toward the limit. */
export function canDuplicateBlock(blocks: LessonContentBlock[], block: LessonContentBlock) {
  return countBlocks(blocks) + countBlocks([block]) <= LESSON_MAX_BLOCKS;
}

export function duplicateBlock(block: LessonContentBlock): LessonContentBlock {
  const copy = { ...block, id: crypto.randomUUID() };
  if (block.columns) {
    copy.columns = block.columns.map((child) => (child ? duplicateBlock(child) : null)) as [
      LessonContentBlock | null,
      LessonContentBlock | null,
    ];
  }
  return copy;
}

function removeNestedBlock(block: LessonContentBlock, id: string): LessonContentBlock | null {
  if (block.id === id) return null;
  if (!Array.isArray(block.columns)) return block;

  const [first, second] = block.columns;
  const nextFirst = first ? removeNestedBlock(first, id) : null;
  const nextSecond = second ? removeNestedBlock(second, id) : null;
  if (nextFirst === first && nextSecond === second) return block;
  return { ...block, columns: [nextFirst, nextSecond] };
}

function visitBlocks(blocks: LessonContentBlock[]): LessonContentBlock[] {
  const visited: LessonContentBlock[] = [];
  for (const block of blocks) {
    visited.push(block);
    if (block.columns) {
      for (const child of block.columns) {
        if (child) visited.push(...visitBlocks([child]));
      }
    }
  }
  return visited;
}

/** Sets one text field; empty values are dropped, matching what the backend stores. */
export function setBlockField(
  block: LessonContentBlock,
  key: BlockContentField,
  value: string,
): LessonContentBlock {
  const content = Object.fromEntries(
    Object.entries({ ...block.content, [key]: value }).filter(([, v]) => v !== ''),
  );
  return { ...block, content };
}

export const getBlockField = (block: LessonContentBlock, key: BlockContentField) => {
  const value = block.content[key];
  return typeof value === 'string' ? value : '';
};

/** Block types the editor can create, in menu order. */
export const ADDABLE_BLOCKS = (
  ['RICH_TEXT', 'ACCORDION', 'IMAGE', 'VIDEO', 'PDF', 'TWO_COLUMN'] as const
).flatMap((type) => {
  const meta = BLOCK_META[type];
  return meta?.create ? [{ type, label: meta.label, icon: meta.icon, create: meta.create }] : [];
});

export type AddableBlock = (typeof ADDABLE_BLOCKS)[number];

export interface BlockChangeSummary {
  /** Top-level blocks that exist in both versions but whose content differs. */
  editedIds: ReadonlySet<string>;
  /** Top-level blocks that were not in the saved version. */
  addedIds: ReadonlySet<string>;
  removedCount: number;
  reordered: boolean;
  /** One per added, removed or edited block, plus one if the order changed. */
  total: number;
}

/** Compares top-level blocks with the last saved version, for the editor's "Edited" markers. */
export function summarizeBlockChanges(
  saved: LessonContentBlock[],
  current: LessonContentBlock[],
): BlockChangeSummary {
  const savedById = new Map(saved.map((block) => [block.id, JSON.stringify(block)]));
  const editedIds = new Set<string>();
  const addedIds = new Set<string>();
  for (const block of current) {
    const before = savedById.get(block.id);
    if (before === undefined) addedIds.add(block.id);
    else if (before !== JSON.stringify(block)) editedIds.add(block.id);
  }
  const currentIds = new Set(current.map((block) => block.id));
  const removedCount = saved.filter((block) => !currentIds.has(block.id)).length;
  const keptSaved = saved.filter((block) => currentIds.has(block.id)).map((block) => block.id);
  const keptCurrent = current.filter((block) => savedById.has(block.id)).map((block) => block.id);
  const reordered = keptSaved.some((id, index) => id !== keptCurrent[index]);
  return {
    editedIds,
    addedIds,
    removedCount,
    reordered,
    total: editedIds.size + addedIds.size + removedCount + (reordered ? 1 : 0),
  };
}

/** Headings the student contents list is built from: rich text only, columns included. */
export function countDocHeadings(blocks: LessonContentBlock[]): number {
  const count = (node: JSONContent): number =>
    (node.type === 'heading' && nodeHasText(node) ? 1 : 0) +
    (node.type === 'heading' ? 0 : (node.content ?? []).reduce((sum, c) => sum + count(c), 0));
  return visitBlocks(blocks).reduce(
    (sum, block) => (block.type === 'RICH_TEXT' ? sum + count(getRichTextDoc(block)) : sum),
    0,
  );
}

export interface BlockIssue {
  /** The top-level block to scroll to (the parent two-column block for a column child). */
  anchorId: string;
  /** The block that needs fixing. */
  blockId: string;
  message: string;
}

/** A block the server refused, as it was when it was sent. */
export interface RefusedBlock {
  block: LessonContentBlock;
  reason: string;
}

const REFUSAL_REASONS: Partial<Record<string, string>> = {
  TOO_LONG: 'has too much text',
  TOO_MANY_NODES: 'has too much text',
  DEPTH_EXCEEDED: 'has lists or boxes nested too deep',
  INVALID_LINK: 'has a link that does not work',
  ASSET_NOT_FOUND: 'uses a file that no longer exists',
  ASSET_ARCHIVED: 'uses an archived file',
  ASSET_NOT_READY: 'uses a file that is not ready',
};

/** Reads INVALID_LESSON_CONTENT `details`: [{ path: "blocks[3].columns[0].content.doc", code }]. */
export function findRefusedBlocks(blocks: LessonContentBlock[], details: unknown): RefusedBlock[] {
  if (!Array.isArray(details)) return [];
  const refused = new Map<LessonContentBlock, string>();
  for (const { path, code } of details as { path?: unknown; code?: unknown }[]) {
    const match = /^blocks\[(\d+)\](?:\.columns\[(\d+)\])?/.exec(String(path));
    if (!match) continue;
    const top = blocks.at(Number(match[1]));
    const block = match[2] ? top?.columns?.[Number(match[2])] : top;
    // The first issue is enough: the rest are often the same text.
    if (block && !refused.has(block)) {
      refused.set(block, REFUSAL_REASONS[String(code)] ?? "can't be saved as it is");
    }
  }
  return [...refused].map(([block, reason]) => ({ block, reason }));
}

/** One message per block that blocks saving, in lesson order, for the editor's banner. */
export function listBlockIssues(
  blocks: LessonContentBlock[],
  incompleteIds: readonly string[],
  invalidAccordionIds: readonly string[],
  refused: readonly RefusedBlock[] = [],
): BlockIssue[] {
  return blocks.flatMap((top, index) =>
    visitBlocks([top]).flatMap((block) => {
      const prefix = `Block ${String(index + 1)} · ${getBlockLabel(block.type)}`;
      if (incompleteIds.includes(block.id)) {
        return [{ anchorId: top.id, blockId: block.id, message: `${prefix} needs a file` }];
      }
      if (invalidAccordionIds.includes(block.id)) {
        return [{ anchorId: top.id, blockId: block.id, message: `${prefix} needs a title` }];
      }
      // Editing a block makes a new object, so its message goes away until the next save.
      const refusal = refused.find((entry) => entry.block === block);
      if (refusal) {
        return [{ anchorId: top.id, blockId: block.id, message: `${prefix} ${refusal.reason}` }];
      }
      return [];
    }),
  );
}

function nodeHasText(node: JSONContent): boolean {
  return Boolean(node.text?.trim()) || (node.content ?? []).some(nodeHasText);
}
