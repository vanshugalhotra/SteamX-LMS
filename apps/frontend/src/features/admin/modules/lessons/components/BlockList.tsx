// The lesson canvas: block cards with insert points between them and the add-block grid at the end.
import { useEffect, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import type { Asset } from '@/features/admin/assets/model/types';
import { LESSON_MAX_BLOCKS } from '../config/lessons.config';
import {
  ADDABLE_BLOCKS,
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
const FOCUS_TARGET = '.ProseMirror[contenteditable="true"], input, .le-ph button';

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
  const full = countBlocks(blocks) >= LESSON_MAX_BLOCKS;
  const addDisabled = disabled || full;
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [recentId, setRecentId] = useState<string | null>(null);
  const recentTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const invalidIds = [...incompleteIds, ...invalidAccordionIds];

  // A new block is selected, scrolled into view and focused so the author can type straight away.
  useEffect(() => {
    if (!recentId) return;
    const element = document.getElementById(blockAnchorId(recentId));
    element?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    element?.querySelector<HTMLElement>(FOCUS_TARGET)?.focus({ preventScroll: true });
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

  if (blocks.length === 0) {
    return (
      <section className="le-empty">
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
    <section aria-label="Lesson content">
      {blocks.map((block, index) => (
        <div
          key={block.id}
          onDragLeave={(event) => {
            if (
              !(event.relatedTarget instanceof Node) ||
              !event.currentTarget.contains(event.relatedTarget)
            ) {
              setDropTargetId((current) => (current === block.id ? null : current));
            }
          }}
          onDragOver={(event) => {
            if (draggedId === null || draggedId === block.id) return;
            event.preventDefault();
            setDropTargetId(block.id);
          }}
          onDrop={(event) => {
            event.preventDefault();
            if (draggedId !== null) {
              const fromIndex = blocks.findIndex((item) => item.id === draggedId);
              if (fromIndex !== -1) onReorder(fromIndex, index);
            }
            setDraggedId(null);
            setDropTargetId(null);
          }}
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
            isDropTarget={dropTargetId === block.id}
            changed={changes.addedIds.has(block.id) || changes.editedIds.has(block.id)}
            onSelect={() => {
              if (selectedId !== block.id) onSelect(block.id);
            }}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', block.id);
              setDraggedId(block.id);
            }}
            onDragEnd={() => {
              setDraggedId(null);
              setDropTargetId(null);
            }}
            onMove={(direction) => {
              onMove(index, direction);
            }}
            onRemove={() => {
              onRemove(block.id);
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
      <p className="le-mt mb-1.5 mt-4">
        {full
          ? `A lesson can have up to ${String(LESSON_MAX_BLOCKS)} blocks.`
          : 'Add a block to the end of the lesson'}
      </p>
      <AddBlockGrid
        disabled={addDisabled}
        onAdd={(create) => {
          add(create());
        }}
      />
    </section>
  );
}
