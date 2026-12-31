import type { JSONContent } from '@tiptap/react';
import { getDocument, type LessonBlock } from './lesson-block';

/** The student contents list appears once a lesson has this many headings. */
export const MIN_CONTENTS_HEADINGS = 3;

export interface TocHeading {
  id: string;
  label: string;
  level: number;
}

interface HeadingCollection {
  headings: TocHeading[];
  idsByBlock: Map<string, string[]>;
  nextId: number;
  prefix: string;
}

function nodeText(node: JSONContent): string {
  return (node.text ?? '') + (node.content ?? []).map(nodeText).join('');
}

function collectDocHeadings(value: unknown, blockId: string, collection: HeadingCollection) {
  const document = getDocument(value);
  const ids: string[] = [];
  const visit = (node: JSONContent) => {
    if (node.type === 'heading') {
      const id = `${collection.prefix}-heading-${String(collection.nextId)}`;
      collection.nextId += 1;
      const label = nodeText(node).trim();
      ids.push(id);
      const level = typeof node.attrs?.level === 'number' ? node.attrs.level : 2;
      if (label) collection.headings.push({ id, label, level });
      return;
    }
    node.content?.forEach(visit);
  };
  document.content?.forEach(visit);
  collection.idsByBlock.set(blockId, ids);
}

// Headings inside accordions stay hidden until opened, so they are left out of the contents.
function collectBlockHeadings(block: LessonBlock, collection: HeadingCollection) {
  if (block.type === 'RICH_TEXT') collectDocHeadings(block.content.doc, block.id, collection);
  block.columns?.forEach((child) => {
    if (child) collectBlockHeadings(child, collection);
  });
}

export function collectHeadings(blocks: LessonBlock[], prefix: string): HeadingCollection {
  const collection: HeadingCollection = {
    headings: [],
    idsByBlock: new Map(),
    nextId: 0,
    prefix,
  };
  blocks.forEach((block) => {
    collectBlockHeadings(block, collection);
  });
  return collection;
}
