// Frame around one lesson block: type pill, reorder/duplicate/remove actions and the body.
import type { DragEvent, MouseEvent, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { LessonIcon, type LessonIconName } from '@/components/lesson-content/lesson-icons';
import { cn } from '@/lib/utils';
import { getBlockLabel } from '../model/blocks';
import type { LessonContentBlock } from '../model/types';

function BlockAction({
  icon,
  label,
  title = label,
  danger,
  disabled,
  onClick,
}: {
  icon: LessonIconName;
  label: string;
  title?: string;
  danger?: boolean;
  disabled: boolean;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={title}
      className={cn('le-ib', danger && 'le-danger')}
      disabled={disabled}
      onClick={onClick}
    >
      <LessonIcon name={icon} />
    </button>
  );
}

export function BlockCard({
  type,
  index,
  count,
  disabled,
  nested = false,
  contextLabel,
  anchorId,
  selected = false,
  invalid = false,
  isNew = false,
  isDropTarget = false,
  changed = false,
  onSelect,
  onDragStart,
  onDragEnd,
  onMove,
  onDuplicate,
  duplicateDisabled = false,
  onRemove,
  children,
}: {
  type: LessonContentBlock['type'];
  index: number;
  count: number;
  disabled: boolean;
  /** Blocks inside a column: no reordering, and duplicating is not possible. */
  nested?: boolean;
  contextLabel?: string;
  anchorId?: string;
  selected?: boolean;
  invalid?: boolean;
  /** Briefly highlights a block that was just added. */
  isNew?: boolean;
  isDropTarget?: boolean;
  /** The block differs from the last saved version. */
  changed?: boolean;
  onSelect?: () => void;
  onDragStart?: (event: DragEvent<HTMLButtonElement>) => void;
  onDragEnd?: () => void;
  onMove?: (direction: -1 | 1) => void;
  onDuplicate?: () => void;
  duplicateDisabled?: boolean;
  onRemove: () => void;
  children: ReactNode;
}) {
  const label = getBlockLabel(type);
  const Element = nested ? 'div' : 'article';
  const move = (event: MouseEvent<HTMLButtonElement>, direction: -1 | 1) => {
    const button = event.currentTarget;
    const opposite = direction === -1 ? button.nextElementSibling : button.previousElementSibling;
    flushSync(() => {
      onMove?.(direction);
    });
    // Moving can drop the focus, and disables the pressed button at the end of the list.
    ((button.disabled ? opposite : button) as HTMLElement | null)?.focus();
  };
  return (
    <Element
      id={anchorId}
      data-t={type}
      className={cn(
        'le-bk',
        nested && 'le-mini lx-mini',
        selected && 'is-selected',
        invalid && 'is-invalid',
        isNew && 'is-new',
        isDropTarget && 'is-drop-target',
      )}
      onMouseDown={onSelect}
      onFocus={onSelect}
    >
      <div className="le-bh">
        {!nested && (
          <button
            type="button"
            aria-label={`Drag ${label} block to reorder`}
            title="Drag to reorder"
            draggable={!disabled}
            disabled={disabled}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            className="le-ib le-grab"
          >
            <LessonIcon name="grip" />
          </button>
        )}
        <span className="lx-pill">
          <i aria-hidden="true" />
          {label}
        </span>
        {changed && <span className="le-mt">Edited</span>}
        <span className="ml-auto" aria-hidden="true" />
        {!nested && (
          <>
            <BlockAction
              icon="up"
              label={`Move ${label} block up`}
              title="Move up"
              disabled={disabled || index === 0}
              onClick={(event) => {
                move(event, -1);
              }}
            />
            <BlockAction
              icon="down"
              label={`Move ${label} block down`}
              title="Move down"
              disabled={disabled || index === count - 1}
              onClick={(event) => {
                move(event, 1);
              }}
            />
          </>
        )}
        <BlockAction
          icon="duplicate"
          label={
            nested
              ? 'Duplicate block. Not available: each column holds one block'
              : `Duplicate ${label} block`
          }
          title={nested ? 'Each column holds one block' : 'Duplicate block'}
          disabled={nested || disabled || duplicateDisabled || !onDuplicate}
          onClick={() => {
            onDuplicate?.();
          }}
        />
        <BlockAction
          icon="trash"
          danger
          label={`Remove ${label} block${contextLabel ? ` from ${contextLabel}` : ''}`}
          title="Remove block"
          disabled={disabled}
          onClick={onRemove}
        />
      </div>
      <div className="le-bd">{children}</div>
    </Element>
  );
}
