import { useId, useState } from 'react';
import { LessonIcon } from '../lesson-icons';
import { RichTextView } from './RichTextView';

/** Student view of an accordion or a hint / reveal-answer block. */
export function AccordionView({
  title,
  hint,
  body,
}: {
  title: string;
  hint: boolean;
  body: unknown;
}) {
  const [revealed, setRevealed] = useState(false);
  const contentId = useId();

  if (hint) {
    const label = title.trim() || 'Show hint';
    const icon = /answer|reveal|solution/i.test(label) ? 'eye' : 'hint';
    return (
      <div className="lx-hnt" data-variant="hint">
        <button
          type="button"
          className="lx-hb"
          aria-expanded={revealed}
          aria-controls={contentId}
          onClick={() => {
            setRevealed((open) => !open);
          }}
        >
          <LessonIcon name={icon} />
          <span>{revealed ? 'Hide' : label}</span>
        </button>
        <div id={contentId} className="lx-hbx" hidden={!revealed}>
          <RichTextView value={body} />
        </div>
      </div>
    );
  }

  return (
    <details className="lx-acd" data-variant="default">
      <summary>
        <span className="min-w-0">
          {title.trim() || <span className="text-xs text-neutral-500">Untitled section</span>}
        </span>
        <LessonIcon name="down" />
      </summary>
      <div className="lx-acb">
        <RichTextView value={body} />
      </div>
    </details>
  );
}
