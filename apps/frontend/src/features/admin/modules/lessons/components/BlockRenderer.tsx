import type { JSONContent } from '@tiptap/react';
import type { Asset } from '@/features/admin/assets/model/types';
import { getBlockLabel, getRichTextDoc, type BlockContentField } from '../model/blocks';
import type { LessonContent, LessonContentBlock } from '../model/types';
import { AccordionBlockEditor } from './AccordionBlockEditor';
import { AssetBlockEditor } from './media/AssetBlockEditor';
import { RichTextEditor } from './richtext/RichTextEditor';
import { TwoColumnBlockEditor } from './TwoColumnBlockEditor';

interface BlockRendererProps {
  block: LessonContentBlock;
  index: number;
  contextLabel?: string;
  allowLayout?: boolean;
  full: boolean;
  assets: LessonContent['assets'];
  incompleteIds: string[];
  invalidAccordionIds: string[];
  disabled: boolean;
  onRichTextChange: (id: string, doc: JSONContent) => void;
  onAttachAsset: (id: string, asset: Asset) => void;
  onFieldChange: (id: string, key: BlockContentField, value: string) => void;
  onAccordionTitleChange: (id: string, title: string) => void;
  onAddColumnBlock: (parentId: string, column: 0 | 1, block: LessonContentBlock) => void;
  onRemoveBlock: (id: string) => void;
  /** Adds a block right after this top-level block (the "/" menu). */
  onInsertAfter?: (block: LessonContentBlock) => void;
}

export function BlockRenderer(props: BlockRendererProps) {
  const {
    block,
    index,
    contextLabel,
    allowLayout = true,
    full,
    assets,
    incompleteIds,
    invalidAccordionIds,
    disabled,
    onRichTextChange,
    onAttachAsset,
    onFieldChange,
    onAccordionTitleChange,
    onAddColumnBlock,
    onRemoveBlock,
    onInsertAfter,
  } = props;
  const nested = contextLabel !== undefined;

  switch (block.type) {
    case 'RICH_TEXT':
      return (
        <RichTextEditor
          label={
            contextLabel ? `${contextLabel} rich text` : `Rich text block ${String(index + 1)}`
          }
          placement={nested ? 'column' : 'top'}
          initialValue={getRichTextDoc(block)}
          editable={!disabled}
          onInsertBlock={full ? undefined : onInsertAfter}
          onChange={(doc) => {
            onRichTextChange(block.id, doc);
          }}
        />
      );
    case 'ACCORDION':
      return (
        <AccordionBlockEditor
          block={block}
          contextLabel={contextLabel}
          invalid={invalidAccordionIds.includes(block.id)}
          disabled={disabled}
          onTitleChange={onAccordionTitleChange}
          onBodyChange={onRichTextChange}
          onVariantChange={(id, value) => {
            onFieldChange(id, 'variant', value);
          }}
        />
      );
    case 'TWO_COLUMN':
      if (!allowLayout) {
        return (
          <p className="le-mt rounded-xl bg-[var(--lx-side)] p-3">
            Layout blocks can’t be nested inside columns.
          </p>
        );
      }
      return (
        <TwoColumnBlockEditor
          block={block}
          disabled={disabled}
          full={full}
          invalidIds={[...incompleteIds, ...invalidAccordionIds]}
          onFieldChange={(key, value) => {
            onFieldChange(block.id, key, value);
          }}
          onAdd={onAddColumnBlock}
          onRemove={onRemoveBlock}
          renderBlock={(child, column) => (
            <BlockRenderer
              {...props}
              block={child}
              contextLabel={`Column ${String(column + 1)}`}
              allowLayout={false}
              onInsertAfter={undefined}
            />
          )}
        />
      );
    case 'IMAGE':
    case 'VIDEO':
    case 'PDF':
      return (
        <AssetBlockEditor
          block={block}
          asset={block.assetId ? assets[block.assetId] : undefined}
          invalid={incompleteIds.includes(block.id)}
          disabled={disabled}
          nested={nested}
          onPick={(asset) => {
            onAttachAsset(block.id, asset);
          }}
          onFieldChange={(key, value) => {
            onFieldChange(block.id, key, value);
          }}
        />
      );
    default:
      return (
        <p className="le-mt rounded-xl bg-[var(--lx-side)] p-3">
          This {getBlockLabel(block.type)} block is preserved. Editing it will be added in a
          follow-up.
        </p>
      );
  }
}
