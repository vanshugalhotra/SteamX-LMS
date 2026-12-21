import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  COLUMN_ADDABLE_BLOCKS,
  COLUMN_GAPS,
  COLUMN_SPLITS,
  type BlockContentField,
} from '../model/blocks';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { COLUMN_GAP_CLASS, COLUMN_SPLIT_CLASS } from '@/components/lesson-content/content-options';
import type { LessonContentBlock } from '../model/types';
import { BlockCard } from './BlockCard';
import { BlockTypeMenu } from './BlockTypeMenu';

type ColumnIndex = 0 | 1;

export function TwoColumnBlockEditor({
  block,
  disabled,
  full,
  onFieldChange,
  renderBlock,
  onAdd,
  onRemove,
}: {
  block: LessonContentBlock;
  disabled: boolean;
  full: boolean;
  onFieldChange: (key: BlockContentField, value: string) => void;
  renderBlock: (child: LessonContentBlock, column: ColumnIndex) => ReactNode;
  onAdd: (parentId: string, column: ColumnIndex, child: LessonContentBlock) => void;
  onRemove: (id: string) => void;
}) {
  const columns = block.columns ?? [null, null];
  const gap = COLUMN_GAPS.find((item) => item === block.content.gap) ?? 'medium';
  const split = COLUMN_SPLITS.find((item) => item === block.content.split) ?? '50-50';
  const gapClass = COLUMN_GAP_CLASS[gap];
  const splitClass = COLUMN_SPLIT_CLASS[split];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <SegmentedControl
          label="Space"
          compact
          inline
          options={COLUMN_GAPS.map((value) => ({
            value,
            label: value === 'none' ? 'None' : value[0].toUpperCase() + value.slice(1),
          }))}
          value={gap}
          disabled={disabled}
          onChange={(value) => {
            onFieldChange('gap', value);
          }}
        />
        <SegmentedControl
          label="Split"
          compact
          inline
          options={COLUMN_SPLITS.map((value) => ({
            value,
            label: value.replace('-', ' / '),
          }))}
          value={split}
          disabled={disabled}
          onChange={(value) => {
            onFieldChange('split', value);
          }}
        />
      </div>
      <div className={`grid grid-cols-1 ${gapClass} ${splitClass}`}>
        {([0, 1] as const).map((column) => {
          const child = columns[column];
          const columnLabel = `Column ${String(column + 1)}`;

          return (
            <section
              key={column}
              aria-label={columnLabel}
              className="min-w-0 space-y-3 rounded-2xl border border-dashed border-brand-line p-3"
            >
              <h3 className="text-xs font-medium text-gray-600">{columnLabel}</h3>
              {child && (
                <BlockCard
                  type={child.type}
                  index={0}
                  count={1}
                  disabled={disabled}
                  nested
                  contextLabel={columnLabel.toLowerCase()}
                  onRemove={() => {
                    onRemove(child.id);
                  }}
                >
                  {renderBlock(child, column)}
                </BlockCard>
              )}
              {!child && (
                <BlockTypeMenu
                  items={COLUMN_ADDABLE_BLOCKS}
                  disabled={disabled || full}
                  label={`Add block to ${columnLabel.toLowerCase()}`}
                  className="flex min-h-35 w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-brand-line text-xs text-gray-600 outline-none hover:bg-brand-side focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                  onSelect={(create) => {
                    onAdd(block.id, column, create());
                  }}
                >
                  <Plus className="size-5" aria-hidden="true" />
                  <span className="font-semibold">Add a block</span>
                  <span className="text-[11px]">One block per column</span>
                </BlockTypeMenu>
              )}
            </section>
          );
        })}
      </div>
      <p className="text-xs leading-5 text-gray-600">
        Each column holds one block: text, image, video, PDF or accordion. On phones the columns
        stack and the split doesn’t apply.
      </p>
    </div>
  );
}
