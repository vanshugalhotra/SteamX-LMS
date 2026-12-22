import { useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import type { Asset } from '@/features/admin/assets/model/types';
import { LESSON_MAX_BLOCKS } from '../config/lessons.config';
import {
  ADDABLE_BLOCKS,
  canDuplicateBlock,
  countBlocks,
  type BlockChangeSummary,
  type BlockContentField,
} from '../model/blocks';
import { BLOCK_ICON_BACKGROUNDS } from './block-icon-styles';
import { cn } from '@/lib/utils';
import type { LessonContent, LessonContentBlock } from '../model/types';
import { AddBlockMenu } from './AddBlockMenu';
import { BlockCard } from './BlockCard';
import { BlockInsertDivider } from './BlockInsertDivider';
import { BlockRenderer } from './BlockRenderer';

export function BlockList({
  blocks,
  assets,
  incompleteIds,
  invalidAccordionIds,
  changes,
  disabled,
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

  if (blocks.length === 0) {
    return (
      <section className="rounded-3xl border-2 border-dashed border-brand-line px-6 py-10 text-center">
        <h2 className="text-base font-semibold text-brand-navy">This lesson is empty</h2>
        <p className="mx-auto mb-5 mt-1 max-w-sm text-xs leading-5 text-gray-600">
          Add your first block to introduce a topic, explain a concept, or share instructions.
        </p>
        <AddBlockMenu disabled={addDisabled} onAdd={onAdd} />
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
              disabled={addDisabled}
              position={index + 1}
              onInsert={(newBlock) => {
                onAdd(newBlock, index);
              }}
            />
          )}
          <BlockCard
            anchorId={`lesson-block-${block.id}`}
            type={block.type}
            index={index}
            count={blocks.length}
            disabled={disabled}
            duplicateDisabled={!canDuplicateBlock(blocks, block)}
            isDropTarget={dropTargetId === block.id}
            changeState={
              changes.addedIds.has(block.id)
                ? 'new'
                : changes.editedIds.has(block.id)
                  ? 'edited'
                  : undefined
            }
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
            />
          </BlockCard>
        </div>
      ))}
      <div className="pt-5">
        <p className="mb-2 text-xs text-gray-600">
          {full
            ? `A lesson can have up to ${String(LESSON_MAX_BLOCKS)} blocks.`
            : 'Add a block to the end of the lesson'}
        </p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {ADDABLE_BLOCKS.map(({ type, label, icon: Icon, create }) => (
            <button
              key={type}
              type="button"
              disabled={addDisabled}
              aria-label={`Add ${label} block`}
              onClick={() => {
                onAdd(create());
              }}
              className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-gray-400/60 bg-white px-1.5 py-2 text-center text-xs font-medium text-brand-navy outline-none hover:border-primary hover:bg-brand-side focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span
                className={cn(
                  'grid size-8 place-items-center rounded-lg',
                  BLOCK_ICON_BACKGROUNDS[type],
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </span>
              {label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
