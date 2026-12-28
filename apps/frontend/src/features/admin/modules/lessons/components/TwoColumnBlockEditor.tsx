// Editor for two-column blocks: spacing and split controls plus one child block per column.
import { useRef, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { COLUMN_GAP_PX, COLUMN_SPLIT_TRACKS } from '@/components/lesson-content/content-options';
import { LessonIcon } from '@/components/lesson-content/lesson-icons';
import {
  ADDABLE_BLOCKS,
  BLOCK_FOCUS_TARGET,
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

  const columnRefs = useRef<(HTMLElement | null)[]>([]);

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
        style={
          { '--gap': COLUMN_GAP_PX[gap], '--split': COLUMN_SPLIT_TRACKS[split] } as CSSProperties
        }
      >
        {([0, 1] as const).map((column) => {
          const child = columns[column];
          const columnLabel = `Column ${String(column + 1)}`;
          return (
            <section
              key={column}
              ref={(section) => {
                columnRefs.current[column] = section;
              }}
              aria-label={columnLabel}
              className="le-col"
            >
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
                    flushSync(() => {
                      onRemove(child.id);
                    });
                    // The pressed button is gone; the "Add a block" button takes its place.
                    columnRefs.current[column]?.querySelector('button')?.focus();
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
                    flushSync(() => {
                      onAdd(block.id, column, create());
                    });
                    columnRefs.current[column]
                      ?.querySelector<HTMLElement>(BLOCK_FOCUS_TARGET)
                      ?.focus();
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
