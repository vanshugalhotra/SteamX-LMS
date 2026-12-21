import type { JSONContent } from '@tiptap/react';
import { useId } from 'react';
import { ChevronDown, Lightbulb } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ACCORDION_TITLE_MAX_LENGTH } from '../config/lessons.config';
import { ACCORDION_VARIANTS, getRichTextDocument } from '../model/blocks';
import type { LessonContentBlock } from '../model/types';
import { RichTextEditor } from './richtext/RichTextEditor';

function getBodyDoc(block: LessonContentBlock): JSONContent {
  const body = block.content.body;
  const doc = typeof body === 'object' && body !== null && 'doc' in body ? body.doc : undefined;
  return getRichTextDocument(doc);
}

export function AccordionBlockEditor({
  block,
  contextLabel,
  invalid,
  disabled,
  onTitleChange,
  onBodyChange,
  onVariantChange,
}: {
  block: LessonContentBlock;
  contextLabel?: string;
  invalid: boolean;
  disabled: boolean;
  onTitleChange: (id: string, value: string) => void;
  onBodyChange: (id: string, doc: JSONContent) => void;
  onVariantChange: (id: string, value: string) => void;
}) {
  const id = useId();
  const title = typeof block.content.title === 'string' ? block.content.title : '';
  const variant = ACCORDION_VARIANTS.find((item) => item === block.content.variant) ?? 'default';
  const errorId = `${id}-error`;

  return (
    <div className="space-y-3">
      <SegmentedControl
        label="Style"
        compact
        inline
        options={[
          { value: 'default', label: 'Accordion' },
          { value: 'hint', label: 'Hint / Reveal answer' },
        ]}
        value={variant}
        disabled={disabled}
        onChange={(value) => {
          onVariantChange(block.id, value);
        }}
      />
      <p className="text-xs leading-5 text-gray-600">
        {variant === 'hint'
          ? 'Students tap the title to reveal the hint or answer.'
          : 'Students tap the title to open or close the content.'}
      </p>
      <div>
        <label htmlFor={`${id}-title`} className="mb-1 block text-xs font-semibold">
          {contextLabel ? `Title (${contextLabel})` : 'Title'}
        </label>
        <Input
          id={`${id}-title`}
          maxLength={ACCORDION_TITLE_MAX_LENGTH}
          readOnly={disabled}
          value={title}
          aria-invalid={invalid}
          aria-describedby={invalid ? errorId : undefined}
          onChange={(event) => {
            onTitleChange(block.id, event.target.value);
          }}
        />
        {invalid && (
          <p id={errorId} role="alert" className="mt-1 text-xs font-medium text-danger">
            Add an accordion title to save this block.
          </p>
        )}
      </div>
      <SegmentedControl
        label="Style"
        options={[
          { value: 'default', label: 'Accordion' },
          { value: 'hint', label: 'Hint / Reveal answer' },
        ]}
        value={variant}
        disabled={disabled}
        onChange={(value) => {
          onVariantChange(block.id, value);
        }}
      />
      <p className="-mt-2 text-[11px] text-gray-600">
        Students tap the title to open or close the content.
      </p>
      <div>
        <p className="mb-1 text-xs font-semibold">Content</p>
        <RichTextEditor
          label={contextLabel ? `Accordion content (${contextLabel})` : 'Accordion content'}
          initialValue={getBodyDoc(block)}
          editable={!disabled}
          onChange={(doc) => {
            onBodyChange(block.id, doc);
          }}
        />
      </div>
      <div className="border-t border-dashed border-brand-line pt-3">
        <p className="mb-2 text-xs text-gray-600">Student view</p>
        <div
          aria-hidden="true"
          className="flex items-center justify-between gap-3 rounded-2xl border border-brand-line bg-brand-side px-4 py-3 text-sm font-semibold text-brand-navy"
        >
          <span className="min-w-0 truncate">
            {variant === 'hint' && (
              <span className="inline-flex items-center gap-2 rounded-full bg-brand-draft px-3 py-1.5 text-xs font-semibold text-brand-draft-ink">
                <Lightbulb className="size-4" aria-hidden="true" />
                {title.trim() || 'More information'}
              </span>
            )}
            {variant !== 'hint' && (title.trim() || 'More information')}
          </span>
          {variant !== 'hint' && <ChevronDown className="size-4 shrink-0 text-gray-600" />}
        </div>
      </div>
    </div>
  );
}
