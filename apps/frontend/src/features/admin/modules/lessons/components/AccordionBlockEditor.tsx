// Editor for accordion blocks, including the "Hint / Reveal answer" style, with a live student view.
import type { JSONContent } from '@tiptap/react';
import { useId } from 'react';
import { AccordionView } from '@/components/lesson-content/LessonContentView';
import { getAccordionBody } from '@/components/lesson-content/content-options';
import { LessonIcon } from '@/components/lesson-content/lesson-icons';
import { ACCORDION_TITLE_MAX_LENGTH } from '../config/lessons.config';
import { ACCORDION_VARIANTS, getRichTextDocument, HINT_DEFAULT_LABEL } from '../model/blocks';
import type { LessonContentBlock } from '../model/types';
import { ControlRow } from './editor-ui';
import { RichTextEditor } from './richtext/RichTextEditor';

type Variant = (typeof ACCORDION_VARIANTS)[number];

const STYLE_OPTIONS = [
  { value: 'default', label: 'Accordion' },
  { value: 'hint', label: 'Hint / Reveal answer' },
] as const;

const COPY: Record<Variant, { title: string; content: string; help: string; placeholder: string }> =
  {
    default: {
      title: 'Title',
      content: 'Content',
      help: 'Students tap the title to open or close the content.',
      placeholder: 'e.g. Common wiring mistakes',
    },
    hint: {
      title: 'Button label',
      content: 'Hidden content',
      help: 'For self-check questions. The content stays hidden until students tap the button.',
      placeholder: 'e.g. Show hint',
    },
  };

const QUICK_LABELS = [HINT_DEFAULT_LABEL, 'Reveal answer'];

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
  const copy = COPY[variant];
  const errorId = `${id}-error`;
  const body = getAccordionBody(block.content);

  return (
    <div>
      <ControlRow
        label="Style"
        options={STYLE_OPTIONS}
        value={variant}
        disabled={disabled}
        onChange={(value) => {
          onVariantChange(block.id, value);
          if (value === 'hint' && !title.trim()) onTitleChange(block.id, HINT_DEFAULT_LABEL);
        }}
      />
      <p className="le-mt mb-2">{copy.help}</p>
      <label htmlFor={`${id}-title`} className="le-fl mt-0">
        {contextLabel ? `${copy.title} (${contextLabel})` : copy.title}
      </label>
      <input
        id={`${id}-title`}
        className="le-in"
        maxLength={ACCORDION_TITLE_MAX_LENGTH}
        readOnly={disabled}
        value={title}
        placeholder={copy.placeholder}
        aria-invalid={invalid}
        aria-describedby={invalid ? errorId : undefined}
        onChange={(event) => {
          onTitleChange(block.id, event.target.value);
        }}
      />
      {invalid && (
        <p id={errorId} role="alert" className="le-err">
          <LessonIcon name="warning" />
          Add a title so students know what’s inside.
        </p>
      )}
      {variant === 'hint' && (
        <div className="le-apk">
          Quick labels
          {QUICK_LABELS.map((label) => (
            <button
              key={label}
              type="button"
              disabled={disabled}
              onClick={() => {
                onTitleChange(block.id, label);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <p className="le-fl">{copy.content}</p>
      <div className="le-in le-rtw">
        <RichTextEditor
          label={contextLabel ? `Accordion content (${contextLabel})` : 'Accordion content'}
          placement="accordion"
          initialValue={getRichTextDocument(body)}
          editable={!disabled}
          onChange={(doc) => {
            onBodyChange(block.id, doc);
          }}
        />
      </div>
      <div className="le-acp">
        <span className="le-acpl">Student view</span>
        <AccordionView title={title} hint={variant === 'hint'} body={body} />
      </div>
    </div>
  );
}
