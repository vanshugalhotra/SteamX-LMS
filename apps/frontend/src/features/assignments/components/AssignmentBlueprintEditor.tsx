import { useId, useRef, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  CircleDot,
  Copy,
  FileUp,
  GripVertical,
  ListOrdered,
  TextCursorInput,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cardClass } from '@/components/ui/card-styles';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { moveItem as moveInList } from '@/lib/move-item';
import { scrollToElement } from '@/lib/scroll';
import { useDragReorder } from '@/lib/use-drag-reorder';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';
import { ITEM_TYPE_LABELS } from '../model/labels';
import type { AssignmentDefaults, AssignmentItemType } from '../model/types';
import {
  questionAnchorId,
  temporaryBlueprintId,
  type ClientBlueprintItem,
} from '../model/blueprint';
import { AssignmentBlueprintItemFields } from './AssignmentBlueprintItemFields';

const DEFAULT_MAX_SIZE_MB = 10;

const QUESTION_TYPES: {
  type: AssignmentItemType;
  description: string;
  icon: LucideIcon;
  tone: string;
}[] = [
  {
    type: 'SINGLE_CHOICE',
    description: 'Pick one answer. Graded automatically.',
    icon: CircleDot,
    tone: 'bg-teal-100',
  },
  {
    type: 'TEXT',
    description: 'Students write an answer.',
    icon: TextCursorInput,
    tone: 'bg-yellow-100',
  },
  {
    type: 'FILE_UPLOAD',
    description: 'Students upload a PDF or image.',
    icon: FileUp,
    tone: 'bg-magenta-100',
  },
];

const hasText = (item: ClientBlueprintItem) =>
  item.prompt.trim() !== '' ||
  (item.type === 'SINGLE_CHOICE' && item.options.some((option) => option.text.trim() !== ''));

interface Props {
  items: ClientBlueprintItem[];
  onChange: (items: ClientBlueprintItem[]) => void;
  defaults: AssignmentDefaults;
  busy: boolean;
  archived: boolean;
  errors: Record<string, string>;
}

export function AssignmentBlueprintEditor({
  items,
  onChange,
  defaults,
  busy,
  archived,
  errors,
}: Props) {
  const limits = defaults.limits;
  const id = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const [removing, setRemoving] = useState<number | null>(null);
  const hasChoice = items.some((item) => item.type === 'SINGLE_CHOICE');
  const hasOther = items.some((item) => item.type === 'TEXT' || item.type === 'FILE_UPLOAD');
  const mixed = hasChoice && hasOther;
  const atLimit = items.length >= limits.maxItems;

  const drag = useDragReorder(
    items.map((item) => item.clientId),
    (from, to) => {
      onChange(moveInList(items, from, to));
    },
  );

  const duplicateItem = (index: number) => {
    if (atLimit) return;
    const copy = { ...structuredClone(items[index]), clientId: temporaryBlueprintId() };
    flushSync(() => {
      onChange([...items.slice(0, index + 1), copy, ...items.slice(index + 1)]);
    });
    const added = document.getElementById(questionAnchorId(copy.clientId));
    if (!added) return;
    added.querySelector<HTMLElement>('input, textarea')?.focus({ preventScroll: true });
    scrollToElement(added);
  };

  const removeItem = (index: number) => {
    flushSync(() => {
      setRemoving(null);
      onChange(items.filter((_, itemIndex) => itemIndex !== index));
    });
    // The pressed button is gone: go to the next question's text, or to the heading.
    const next = listRef.current?.children[Math.min(index, items.length - 2)];
    (next?.querySelector<HTMLElement>('input, textarea') ?? headingRef.current)?.focus();
  };

  const moveItem = (event: MouseEvent<HTMLElement>, index: number, direction: -1 | 1) => {
    const button = event.currentTarget;
    const opposite = direction === -1 ? button.nextElementSibling : button.previousElementSibling;
    flushSync(() => {
      onChange(moveInList(items, index, index + direction));
    });
    // Moving can drop the focus, and disables the pressed button at the end of the list.
    ((button.matches(':disabled') ? opposite : button) as HTMLElement | null)?.focus();
  };

  const updateItem = (index: number, item: ClientBlueprintItem) => {
    const next = [...items];
    next[index] = item;
    onChange(next);
  };

  const addItem = (type: AssignmentItemType) => {
    if (archived || atLimit) return;
    if (type === 'SINGLE_CHOICE' && hasOther) return;
    if (type !== 'SINGLE_CHOICE' && hasChoice) return;
    let item: ClientBlueprintItem;
    if (type === 'SINGLE_CHOICE') {
      item = {
        clientId: temporaryBlueprintId(),
        type,
        prompt: '',
        options: [
          { text: '', isCorrect: false },
          { text: '', isCorrect: false },
        ],
      };
    } else if (type === 'TEXT') {
      item = {
        clientId: temporaryBlueprintId(),
        type,
        prompt: '',
        config: { maxLength: limits.text.maxLength },
      };
    } else {
      item = {
        clientId: temporaryBlueprintId(),
        type,
        prompt: '',
        config: {
          maxFiles: limits.fileUpload.minFiles,
          maxSizeMb: Math.min(DEFAULT_MAX_SIZE_MB, limits.fileUpload.maxSizeMb),
          allowedTypes: limits.fileUpload.allowedTypes,
        },
      };
    }
    onChange([...items, item]);
  };

  // Why some types can't be added right now.
  let addNote = 'Use only Single choice, or mix Text and File upload.';
  if (atLimit) addNote = `You have reached the limit of ${plural(limits.maxItems, 'question')}.`;
  else if (hasChoice) addNote = 'Single choice can’t be mixed with Text or File upload questions.';
  else if (hasOther) addNote = 'Text and File upload can’t be mixed with Single choice questions.';

  return (
    <section aria-labelledby={`${id}-title`} className={cardClass}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-lg bg-yellow-100"
        >
          <ListOrdered className="size-5 text-neutral-800" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <h2
            id={`${id}-title`}
            ref={headingRef}
            tabIndex={-1}
            className="font-sans text-base font-semibold text-neutral-900 outline-none"
          >
            Questions
          </h2>
          <p className="mt-0.5 text-sm text-neutral-600">Students see them in this order.</p>
        </div>
        {items.length > 0 && (
          <p className="shrink-0 text-sm font-medium text-neutral-600">
            {plural(items.length, 'question')}
          </p>
        )}
      </div>
      {mixed && (
        <Alert className="mt-4">
          Single choice questions can&apos;t be mixed with text or file upload questions. Remove
          every question of one kind.
        </Alert>
      )}
      {errors.blueprint && (
        <p data-invalid className="mt-4 text-sm text-danger-ink">
          {errors.blueprint}
        </p>
      )}
      {items.length > 0 && (
        <ol ref={listRef} className="mt-5 space-y-4">
          {items.map((item, index) => {
            const { icon: TypeIcon, tone } =
              QUESTION_TYPES.find(({ type }) => type === item.type) ?? QUESTION_TYPES[0];
            const number = String(index + 1);
            return (
              <li
                key={item.clientId}
                id={questionAnchorId(item.clientId)}
                tabIndex={-1}
                {...drag.itemProps}
                className={cn(
                  'scroll-mt-24 rounded-lg outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  drag.draggedId === item.clientId && 'relative z-5 bg-white shadow-lg',
                )}
              >
                <fieldset
                  disabled={busy || archived}
                  className="min-w-0 rounded-lg border border-neutral-300"
                >
                  <legend className="sr-only">Question {number}</legend>
                  <div className="flex flex-wrap items-center gap-x-2.5 rounded-t-lg border-b border-border bg-neutral-50 px-2 py-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="-mr-2 cursor-grab touch-none text-neutral-500 active:cursor-grabbing"
                      aria-label={`Drag question ${number} to reorder`}
                      title="Drag to reorder"
                      disabled={items.length === 1}
                      {...drag.handleProps(item.clientId)}
                    >
                      <GripVertical aria-hidden="true" />
                    </Button>
                    <span
                      aria-hidden="true"
                      className={cn('grid size-8 shrink-0 place-items-center rounded-lg', tone)}
                    >
                      <TypeIcon className="size-4 text-neutral-800" strokeWidth={1.75} />
                    </span>
                    <p className="min-w-0 text-sm font-semibold text-neutral-900">
                      Question {number}
                      <span className="font-normal text-neutral-600 max-sm:block sm:ml-2">
                        {ITEM_TYPE_LABELS[item.type]}
                      </span>
                    </p>
                    <div className="ml-auto flex">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Move question ${number} up`}
                        disabled={index === 0}
                        onClick={(event) => {
                          moveItem(event, index, -1);
                        }}
                      >
                        <ArrowUp aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Move question ${number} down`}
                        disabled={index === items.length - 1}
                        onClick={(event) => {
                          moveItem(event, index, 1);
                        }}
                      >
                        <ArrowDown aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Duplicate question ${number}`}
                        title="Duplicate"
                        disabled={atLimit}
                        onClick={() => {
                          duplicateItem(index);
                        }}
                      >
                        <Copy aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="hover:bg-danger-tint hover:text-danger-ink"
                        aria-label={`Remove question ${number}`}
                        onClick={() => {
                          if (hasText(item)) setRemoving(index);
                          else removeItem(index);
                        }}
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                  <div
                    className={cn(
                      'px-3 pt-3 sm:px-4 sm:pt-4',
                      // The last field already brings its own space below.
                      item.type === 'SINGLE_CHOICE' && 'pb-3 sm:pb-4',
                    )}
                  >
                    <AssignmentBlueprintItemFields
                      item={item}
                      index={index}
                      onChange={(nextItem) => {
                        updateItem(index, nextItem);
                      }}
                      defaults={defaults}
                      errors={errors}
                    />
                  </div>
                </fieldset>
              </li>
            );
          })}
        </ol>
      )}
      {archived && items.length === 0 && (
        <p className="mt-4 text-sm text-neutral-600">No questions were added.</p>
      )}
      {!archived && (
        <div role="group" aria-labelledby={`${id}-add`} className="mt-5">
          <h3 id={`${id}-add`} className="font-sans text-sm font-semibold text-neutral-900">
            {items.length === 0 ? 'Add your first question' : 'Add another question'}
          </h3>
          <p className="mt-0.5 text-sm text-neutral-600">{addNote}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {QUESTION_TYPES.map(({ type, description, icon: Icon, tone }) => (
              <button
                key={type}
                type="button"
                aria-label={ITEM_TYPE_LABELS[type]}
                aria-describedby={`${id}-${type}`}
                disabled={
                  busy ||
                  atLimit ||
                  (type === 'SINGLE_CHOICE' && hasOther) ||
                  (type !== 'SINGLE_CHOICE' && hasChoice)
                }
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-dashed border-neutral-400 p-3 text-left transition-colors hover:border-neutral-600 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-neutral-400 disabled:hover:bg-white motion-reduce:transition-none"
                onClick={() => {
                  addItem(type);
                }}
              >
                <span
                  aria-hidden="true"
                  className={cn('grid size-9 shrink-0 place-items-center rounded-lg', tone)}
                >
                  <Icon className="size-4.5 text-neutral-800" strokeWidth={1.75} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-neutral-900">
                    {ITEM_TYPE_LABELS[type]}
                  </span>
                  <span id={`${id}-${type}`} className="mt-0.5 block text-xs text-neutral-600">
                    {description}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      <ConfirmDialog
        open={removing !== null}
        tone="danger"
        title={`Remove question ${String((removing ?? 0) + 1)}?`}
        description="Its text will be lost."
        confirmLabel="Remove"
        onConfirm={() => {
          if (removing !== null) removeItem(removing);
        }}
        onCancel={() => {
          setRemoving(null);
        }}
      />
    </section>
  );
}
