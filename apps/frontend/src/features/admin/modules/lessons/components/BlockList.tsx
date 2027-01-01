// The lesson canvas: block cards with insert points between them and the add-block grid at the end.
import { scrollToElement } from '@/lib/scroll';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { JSONContent } from '@tiptap/react';
import { Alert } from '@/components/ui/alert';
import { useDragReorder } from '@/lib/use-drag-reorder';
import type { Asset } from '@/features/admin/assets/model/types';
import { LESSON_BLOCKS_WARNING, LESSON_MAX_BLOCKS } from '../config/lessons.config';
import {
  ADDABLE_BLOCKS,
  BLOCK_FOCUS_TARGET,
  blockAnchorId,
  canDuplicateBlock,
  countBlocks,
  type AddableBlock,
  type BlockChangeSummary,
  type BlockContentField,
} from '../model/blocks';
import type { LessonContent, LessonContentBlock } from '../model/types';
import { BlockCard } from './BlockCard';
import { BlockInsertDivider, BlockTile } from './BlockTypeMenu';
import { BlockRenderer } from './BlockRenderer';

const NEW_BLOCK_HIGHLIGHT_MS = 1500;

function AddBlockGrid({
  disabled,
  onAdd,
}: {
  disabled: boolean;
  onAdd: (create: AddableBlock['create']) => void;
}) {
  return (
    <div className="le-add">
      {ADDABLE_BLOCKS.map(({ type, label, icon, create }) => (
        <button
          key={type}
          type="button"
          className="le-tl"
          disabled={disabled}
          aria-label={`Add ${label} block`}
          onClick={() => {
            onAdd(create);
          }}
        >
          <BlockTile type={type} label={label} icon={icon} />
        </button>
      ))}
    </div>
  );
}

export function BlockList({
  blocks,
  assets,
  incompleteIds,
  invalidAccordionIds,
  changes,
  disabled,
  selectedId,
  onSelect,
  onAdd,
  onMove,
  onReorder,
  onRemove,
  onDuplicate,
  onRichTextChange,
  onAttachAsset,
  onFieldChange,
  onAccordionTitleChange,
  onAddColumnBlock,
}: {
  blocks: LessonContentBlock[];
  assets: LessonContent['assets'];
  incompleteIds: string[];
  invalidAccordionIds: string[];
  changes: BlockChangeSummary;
  disabled: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAdd: (block: LessonContentBlock, index?: number) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onRemove: (id: string) => void;
  onDuplicate: (id: string) => void;
  onRichTextChange: (id: string, doc: JSONContent) => void;
  onAttachAsset: (id: string, asset: Asset) => void;
  onFieldChange: (id: string, key: BlockContentField, value: string) => void;
  onAccordionTitleChange: (id: string, title: string) => void;
  onAddColumnBlock: (parentId: string, column: 0 | 1, block: LessonContentBlock) => void;
}) {
  const blockCount = countBlocks(blocks);
  const full = blockCount >= LESSON_MAX_BLOCKS;
  const addDisabled = disabled || full;
  const drag = useDragReorder(
    blocks.map((block) => block.id),
    onReorder,
  );
  const [recentId, setRecentId] = useState<string | null>(null);
  const rootRef = useRef<HTMLElement>(null);
  const recentTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const invalidIds = [...incompleteIds, ...invalidAccordionIds];

  // A new block is selected, scrolled into view and focused so the author can type straight away.
  useEffect(() => {
    if (!recentId) return;
    const element = document.getElementById(blockAnchorId(recentId));
    if (element) scrollToElement(element, 'nearest');
    element?.querySelector<HTMLElement>(BLOCK_FOCUS_TARGET)?.focus({ preventScroll: true });
    recentTimer.current = setTimeout(() => {
      setRecentId(null);
    }, NEW_BLOCK_HIGHLIGHT_MS);
    return () => {
      if (recentTimer.current) clearTimeout(recentTimer.current);
    };
  }, [recentId]);

  const add = (block: LessonContentBlock, index?: number) => {
    onAdd(block, index);
    onSelect(block.id);
    setRecentId(block.id);
  };

  const remove = (index: number) => {
    // The pressed button goes away with its block: go to the next block, or to the add buttons.
    const next = blocks.at(index + 1) ?? (index > 0 ? blocks[index - 1] : undefined);
    flushSync(() => {
      onRemove(blocks[index].id);
    });
    const target = next
      ? document.getElementById(blockAnchorId(next.id))
      : rootRef.current?.querySelector('.le-add');
    target?.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
  };

  if (blocks.length === 0) {
    return (
      <section ref={rootRef} className="le-empty">
        <h2>This lesson is empty</h2>
        <p>Add your first block. Mix text, media and layouts, then reorder them as you go.</p>
        <AddBlockGrid
          disabled={addDisabled}
          onAdd={(create) => {
            add(create());
          }}
        />
      </section>
    );
  }

  return (
    <section ref={rootRef} aria-label="Lesson content">
      {blocks.map((block, index) => (
        <div
          key={block.id}
          {...drag.itemProps}
          className={drag.draggedId === block.id ? 'relative z-5' : undefined}
        >
          {index > 0 && (
            <BlockInsertDivider
              items={ADDABLE_BLOCKS}
              disabled={addDisabled}
              position={index + 1}
              onInsert={(create) => {
                add(create(), index);
              }}
            />
          )}
          <BlockCard
            anchorId={blockAnchorId(block.id)}
            type={block.type}
            index={index}
            count={blocks.length}
            disabled={disabled}
            duplicateDisabled={!canDuplicateBlock(blocks, block)}
            selected={selectedId === block.id}
            invalid={invalidIds.includes(block.id)}
            isNew={recentId === block.id}
            isDragging={drag.draggedId === block.id}
            changed={changes.addedIds.has(block.id) || changes.editedIds.has(block.id)}
            onSelect={() => {
              if (selectedId !== block.id) onSelect(block.id);
            }}
            {...drag.handleProps(block.id)}
            onMove={(direction) => {
              onMove(index, direction);
            }}
            onRemove={() => {
              remove(index);
            }}
            onDuplicate={() => {
              onDuplicate(block.id);
            }}
          >
            <BlockRenderer
              block={block}
              index={index}
              full={full}
              assets={assets}
              incompleteIds={incompleteIds}
              invalidAccordionIds={invalidAccordionIds}
              disabled={disabled}
              onRichTextChange={onRichTextChange}
              onAttachAsset={onAttachAsset}
              onFieldChange={onFieldChange}
              onAccordionTitleChange={onAccordionTitleChange}
              onAddColumnBlock={onAddColumnBlock}
              onRemoveBlock={onRemove}
              onInsertAfter={(newBlock) => {
                add(newBlock, index + 1);
              }}
            />
          </BlockCard>
        </div>
      ))}
      {blockCount >= LESSON_BLOCKS_WARNING && (
        <Alert variant="warning" className="mt-4">
          {blockCount} of {LESSON_MAX_BLOCKS} blocks used. Continue in a new lesson.
        </Alert>
      )}
      {!full && <p className="le-mt mb-1.5 mt-4">Add a block to the end of the lesson</p>}
      <AddBlockGrid
        disabled={addDisabled}
        onAdd={(create) => {
          add(create());
        }}
      />
    </section>
  );
}
