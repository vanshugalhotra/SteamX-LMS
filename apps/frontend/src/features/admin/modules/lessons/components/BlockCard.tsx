import type { DragEvent, ReactNode } from 'react';
import { ChevronDown, ChevronUp, Copy, GripVertical, Trash2, type LucideIcon } from 'lucide-react';
import { BLOCK_META, FALLBACK_ACCENT, getBlockLabel } from '../model/blocks';
import type { LessonContentBlock } from '../model/types';
import { cn } from '@/lib/utils';

function BlockAction({
  icon: Icon,
  label,
  danger,
  ...props
}: {
  icon: LucideIcon;
  label: string;
  danger?: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'grid size-8 place-items-center rounded-lg text-gray-600 outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40',
        danger ? 'hover:bg-danger-soft hover:text-danger' : 'hover:bg-gray-100',
      )}
      {...props}
    >
      <Icon className="size-4" aria-hidden="true" />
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
  isDropTarget = false,
  changeState,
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
  nested?: boolean;
  contextLabel?: string;
  anchorId?: string;
  isDropTarget?: boolean;
  /** Marks blocks that differ from the last saved version. */
  changeState?: 'edited' | 'new';
  onDragStart?: (event: DragEvent<HTMLButtonElement>) => void;
  onDragEnd?: () => void;
  onMove?: (direction: -1 | 1) => void;
  onDuplicate?: () => void;
  duplicateDisabled?: boolean;
  onRemove: () => void;
  children: ReactNode;
}) {
  const label = getBlockLabel(type);
  const accent = BLOCK_META[type]?.accent ?? FALLBACK_ACCENT;
  return (
    <article
      className={cn(
        'relative rounded-2xl border border-brand-line bg-white before:absolute before:inset-y-3 before:-left-px before:w-1.5 before:rounded-full',
        isDropTarget && 'ring-2 ring-primary ring-offset-2',
        accent,
      )}
      id={anchorId}
    >
      <div className="flex items-center gap-2 px-4 pt-3">
        {!nested && (
          <button
            type="button"
            aria-label={`Drag ${label} block to reorder`}
            title={`Drag ${label} block to reorder`}
            draggable={!disabled}
            disabled={disabled}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            className="grid size-8 cursor-grab place-items-center rounded-lg text-gray-400 outline-none hover:bg-gray-100 hover:text-gray-600 focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
          >
            <GripVertical className="size-4" aria-hidden="true" />
          </button>
        )}
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600">
          <span className="size-2 rounded-full bg-gray-400" aria-hidden="true" />
          {label}
        </span>
        {changeState && (
          <span className="text-xs text-gray-600">{changeState === 'new' ? 'New' : 'Edited'}</span>
        )}
        <div className="ml-auto flex">
          {!nested && (
            <>
              <BlockAction
                icon={ChevronUp}
                label={`Move ${label} block up`}
                disabled={disabled || index === 0}
                onClick={() => {
                  onMove?.(-1);
                }}
              />
              <BlockAction
                icon={ChevronDown}
                label={`Move ${label} block down`}
                disabled={disabled || index === count - 1}
                onClick={() => {
                  onMove?.(1);
                }}
              />
              {onDuplicate && (
                <BlockAction
                  icon={Copy}
                  label={`Duplicate ${label} block`}
                  disabled={disabled || duplicateDisabled}
                  onClick={onDuplicate}
                />
              )}
            </>
          )}
          <BlockAction
            icon={Trash2}
            danger
            label={`Remove ${label} block${contextLabel ? ` from ${contextLabel}` : ''}`}
            disabled={disabled}
            onClick={onRemove}
          />
        </div>
      </div>
      <div className="p-3 sm:p-4">{children}</div>
    </article>
  );
}
