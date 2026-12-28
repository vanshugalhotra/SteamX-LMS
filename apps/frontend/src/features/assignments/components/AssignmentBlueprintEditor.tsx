import { useRef, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { AlertTriangle, ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { moveItem as moveInList } from '@/lib/move-item';
import { plural } from '@/lib/plural';
import type { AssignmentDefaults } from '../model/types';
import { temporaryBlueprintId, type ClientBlueprintItem } from '../model/blueprint';
import { AssignmentBlueprintItemFields } from './AssignmentBlueprintItemFields';

const DEFAULT_MAX_SIZE_MB = 10;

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
  const headingRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const [removing, setRemoving] = useState<number | null>(null);
  const hasChoice = items.some((item) => item.type === 'SINGLE_CHOICE');
  const hasOther = items.some((item) => item.type === 'TEXT' || item.type === 'FILE_UPLOAD');
  const mixed = hasChoice && hasOther;
  const atLimit = items.length >= limits.maxItems;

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

  const addItem = (type: 'SINGLE_CHOICE' | 'TEXT' | 'FILE_UPLOAD') => {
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

  return (
    <section className="rounded-[20px] border border-gray-200 bg-white p-5.5">
      <div>
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-[17px] font-bold text-brand-navy outline-none"
        >
          Questions
        </h2>
        <p className="mt-1 text-[13px] text-gray-500">
          Questions appear to students in this order.{' '}
          {items.length ? `${plural(items.length, 'question')} so far.` : 'Nothing added yet.'}
        </p>
      </div>
      {mixed && (
        <Alert className="mt-4">
          Single choice questions can&apos;t be mixed with text or file upload questions.
        </Alert>
      )}
      {errors.blueprint && (
        <p data-invalid className="mt-3 text-xs text-danger">
          {errors.blueprint}
        </p>
      )}
      {items.length === 0 ? (
        <div className="px-5 py-7 text-center">
          <div className="relative mx-auto h-18 w-24" aria-hidden="true">
            <span className="absolute left-1 top-1.5 size-10 rounded-full bg-[#FF6955]" />
            <span className="absolute left-8.5 top-6.5 size-9.5 -rotate-10 rounded-[11px] bg-[#62CABD]" />
            <span className="absolute left-14.5 top-0 border-x-19 border-b-33 border-x-transparent border-b-[#F2C13B]" />
            <span className="absolute left-16 top-11 h-3.5 w-7 rounded-t-[28px] bg-[#F293D5]" />
          </div>
          <h3 className="mt-2 text-[19px] font-bold text-brand-navy">Add your first question</h3>
          <p className="mx-auto mt-2 max-w-md text-[14px] leading-relaxed text-gray-500">
            Use either Single choice questions only, or any mix of Text and File upload.
          </p>
        </div>
      ) : (
        <ol ref={listRef} className="mt-4 grid gap-3.5">
          {items.map((item, index) => (
            <fieldset
              key={item.clientId}
              disabled={busy || archived}
              className="grid gap-3.5 rounded-[18px] border-[1.5px] border-gray-200 p-4"
            >
              <legend className="sr-only">Question {String(index + 1)}</legend>
              <div className="flex items-center gap-2.5">
                <span
                  className={`grid size-7.5 shrink-0 place-items-center rounded-full text-[13px] font-bold ${
                    item.type === 'SINGLE_CHOICE'
                      ? 'bg-[#62CABD]'
                      : item.type === 'TEXT'
                        ? 'bg-[#F2C13B]'
                        : 'bg-[#F293D5]'
                  }`}
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <b className="text-[14px]">
                  {item.type === 'SINGLE_CHOICE'
                    ? 'Single choice'
                    : item.type === 'TEXT'
                      ? 'Text'
                      : 'File upload'}
                </b>
                <div className="ml-auto flex gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    className="size-9.5 p-0"
                    aria-label={`Move question ${String(index + 1)} up`}
                    disabled={index === 0}
                    onClick={(event) => {
                      moveItem(event, index, -1);
                    }}
                  >
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    className="size-9.5 p-0"
                    aria-label={`Move question ${String(index + 1)} down`}
                    disabled={index === items.length - 1}
                    onClick={(event) => {
                      moveItem(event, index, 1);
                    }}
                  >
                    <ArrowDown className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    className="size-9.5 p-0"
                    aria-label={`Remove question ${String(index + 1)}`}
                    onClick={() => {
                      if (hasText(item)) setRemoving(index);
                      else removeItem(index);
                    }}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
              <AssignmentBlueprintItemFields
                item={item}
                index={index}
                onChange={(nextItem) => {
                  updateItem(index, nextItem);
                }}
                defaults={defaults}
                errors={errors}
              />
            </fieldset>
          ))}
        </ol>
      )}
      {!archived && (
        <div className="mt-4 flex flex-wrap gap-2.5" role="group" aria-label="Add a question">
          {(['SINGLE_CHOICE', 'TEXT', 'FILE_UPLOAD'] as const).map((type) => (
            <Button
              key={type}
              type="button"
              variant="secondary"
              className="rounded-full border-gray-200 bg-white px-4.5"
              disabled={
                busy ||
                atLimit ||
                (type === 'SINGLE_CHOICE' && hasOther) ||
                (type !== 'SINGLE_CHOICE' && hasChoice)
              }
              onClick={() => {
                addItem(type);
              }}
            >
              <Plus className="size-4" />
              {type === 'SINGLE_CHOICE'
                ? 'Single choice'
                : type === 'TEXT'
                  ? 'Text'
                  : 'File upload'}
            </Button>
          ))}
        </div>
      )}
      {items.length > 0 && (
        <p className="mt-4 flex items-start gap-2 text-[13px] text-gray-500">
          <AlertTriangle className="mt-0.5 size-4.5 shrink-0" aria-hidden="true" />
          {mixed
            ? 'Remove every question of the other type.'
            : hasChoice
              ? 'Single choice can’t be mixed with Text or File upload questions.'
              : 'Text and File upload can’t be mixed with Single choice questions.'}
        </p>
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
