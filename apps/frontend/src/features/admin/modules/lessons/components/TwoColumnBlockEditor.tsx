// Editor for two-column blocks: spacing and split controls plus one child block per column.
import type { CSSProperties, ReactNode } from 'react';
import { LessonIcon } from '@/components/lesson-content/lesson-icons';
import {
  ADDABLE_BLOCKS,
  COLUMN_GAPS,
  COLUMN_SPLITS,
  type BlockContentField,
} from '../model/blocks';
import type { LessonContentBlock } from '../model/types';
import { BlockCard } from './BlockCard';
import { BlockTypeMenu } from './BlockTypeMenu';
import { Segmented } from './editor-ui';

type ColumnIndex = 0 | 1;

const GAP_OPTIONS = COLUMN_GAPS.map((value) => ({
  value,
  label: value[0].toUpperCase() + value.slice(1),
}));
const SPLIT_OPTIONS = COLUMN_SPLITS.map((value) => ({ value, label: value.replace('-', ' / ') }));
const GAP_PX: Record<(typeof COLUMN_GAPS)[number], string> = {
  none: '0px',
  small: '8px',
  medium: '16px',
  large: '32px',
};
const SPLIT_TRACKS: Record<(typeof COLUMN_SPLITS)[number], string> = {
  '50-50': 'minmax(0,1fr) minmax(0,1fr)',
  '33-67': 'minmax(0,1fr) minmax(0,2fr)',
  '67-33': 'minmax(0,2fr) minmax(0,1fr)',
};
const NOT_IN_COLUMNS = { TWO_COLUMN: 'Not in columns' } as const;

export function TwoColumnBlockEditor({
  block,
  disabled,
  full,
  invalidIds,
  onFieldChange,
  renderBlock,
  onAdd,
  onRemove,
}: {
  block: LessonContentBlock;
  disabled: boolean;
  full: boolean;
  invalidIds: readonly string[];
  onFieldChange: (key: BlockContentField, value: string) => void;
  renderBlock: (child: LessonContentBlock, column: ColumnIndex) => ReactNode;
  onAdd: (parentId: string, column: ColumnIndex, child: LessonContentBlock) => void;
  onRemove: (id: string) => void;
}) {
  const columns = block.columns ?? [null, null];
  const gap = COLUMN_GAPS.find((item) => item === block.content.gap) ?? 'medium';
  const split = COLUMN_SPLITS.find((item) => item === block.content.split) ?? '50-50';

  return (
    <div>
      <div className="le-ctl">
        <span aria-hidden="true">Space</span>
        <Segmented
          label="Space"
          options={GAP_OPTIONS}
          value={gap}
          disabled={disabled}
          onChange={(value) => {
            onFieldChange('gap', value);
          }}
        />
        <span aria-hidden="true">Split</span>
        <Segmented
          label="Split"
          options={SPLIT_OPTIONS}
          value={split}
          disabled={disabled}
          onChange={(value) => {
            onFieldChange('split', value);
          }}
        />
      </div>
      <div
        className="le-cc"
        style={{ '--gap': GAP_PX[gap], '--split': SPLIT_TRACKS[split] } as CSSProperties}
      >
        {([0, 1] as const).map((column) => {
          const child = columns[column];
          const columnLabel = `Column ${String(column + 1)}`;
          return (
            <section key={column} aria-label={columnLabel} className="le-col">
              <h4>{columnLabel}</h4>
              {child ? (
                <BlockCard
                  type={child.type}
                  index={0}
                  count={1}
                  disabled={disabled}
                  nested
                  invalid={invalidIds.includes(child.id)}
                  contextLabel={columnLabel.toLowerCase()}
                  onRemove={() => {
                    onRemove(child.id);
                  }}
                >
                  {renderBlock(child, column)}
                </BlockCard>
              ) : (
                <BlockTypeMenu
                  items={ADDABLE_BLOCKS}
                  disabledItems={NOT_IN_COLUMNS}
                  variant="grid"
                  title="Add to this column"
                  note="Each column holds exactly one block."
                  disabled={disabled || full}
                  label={`Add block to ${columnLabel.toLowerCase()}`}
                  className="le-sl"
                  onSelect={(create) => {
                    onAdd(block.id, column, create());
                  }}
                >
                  <LessonIcon name="plus" />
                  Add a block
                  <small>One block per column</small>
                </BlockTypeMenu>
              )}
            </section>
          );
        })}
      </div>
      <p className="le-mt mt-2.5">
        Each column holds one block: text, image, video, PDF or accordion. On phones the columns
        stack and the split doesn’t apply.
      </p>
    </div>
  );
}
