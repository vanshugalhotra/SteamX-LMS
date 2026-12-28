// Floating bar above the table, callout or code block the caret is in.
import { useEffect, useState, type RefObject, type ReactNode } from 'react';
import { useEditorState, type Editor } from '@tiptap/react';
import { CALLOUT_VARIANTS } from '@/components/lesson-content/content-options';
import { LessonIcon } from '@/components/lesson-content/lesson-icons';
import { CALLOUT_LABELS } from './toolbar-config';

const CODE_LANGUAGES = [
  { label: 'Plain text', value: '' },
  { label: 'Python', value: 'python' },
  { label: 'C++', value: 'cpp' },
  { label: 'JavaScript', value: 'javascript' },
  { label: 'HTML', value: 'html' },
  { label: 'Java', value: 'java' },
] as const;

function getContextNode(editor: Editor) {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (
      node.type.name === 'callout' ||
      node.type.name === 'codeBlock' ||
      node.type.name === 'table'
    ) {
      return { type: node.type.name, pos: $from.before(depth), node };
    }
  }
  return null;
}

function hasHeaderRow(editor: Editor) {
  const table = getContextNode(editor);
  if (table?.type !== 'table') return false;
  let hasHeader = false;
  table.node.firstChild?.forEach((cell) => {
    if (cell.type.name === 'tableHeader') hasHeader = true;
  });
  return hasHeader;
}

function ContextButton({
  label,
  pressed,
  disabled,
  danger,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={danger && typeof children !== 'string' ? label : undefined}
      aria-pressed={pressed}
      disabled={disabled}
      className={danger ? 'le-danger' : undefined}
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

const Divider = () => <i className="le-dv" aria-hidden="true" />;

export function RichTextContextToolbar({
  editor,
  containerRef,
  disabled,
}: {
  editor: Editor;
  containerRef: RefObject<HTMLDivElement | null>;
  disabled: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const context = getContextNode(current);
      return {
        type: context?.type ?? null,
        pos: current.state.selection.from,
        variant: current.getAttributes('callout').variant as string | undefined,
        language: current.getAttributes('codeBlock').language as string | undefined,
        hasHeader: hasHeaderRow(current),
        canDeleteRow: current.can().deleteRow(),
        canDeleteColumn: current.can().deleteColumn(),
      };
    },
  });

  // The caret starts in the first node, so a lesson that opens with a table would show the bar.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const onFocusIn = () => {
      setFocused(true);
    };
    const onFocusOut = (event: FocusEvent) => {
      setFocused(container.contains(event.relatedTarget as Node | null));
    };
    container.addEventListener('focusin', onFocusIn);
    container.addEventListener('focusout', onFocusOut);
    return () => {
      container.removeEventListener('focusin', onFocusIn);
      container.removeEventListener('focusout', onFocusOut);
    };
  }, [containerRef]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (disabled || !state.type) {
        setPosition(null);
        return;
      }
      const context = getContextNode(editor);
      const container = containerRef.current;
      const node = context ? editor.view.nodeDOM(context.pos) : null;
      if (!(node instanceof HTMLElement) || !container) {
        setPosition(null);
        return;
      }
      const nodeRect = node.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      setPosition({
        left: Math.max(0, nodeRect.left - containerRect.left),
        // Bar height (38px) plus the 6px gap from the reference design.
        top: nodeRect.top - containerRect.top - 44,
      });
    });
    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [containerRef, disabled, editor, state.pos, state.type]);

  if (disabled || !focused || !state.type || !position) return null;

  if (state.type === 'callout') {
    return (
      <div role="toolbar" aria-label="Callout controls" className="le-cx" style={position}>
        <small>Callout</small>
        {CALLOUT_VARIANTS.map((variant) => (
          <ContextButton
            key={variant}
            label={CALLOUT_LABELS[variant]}
            pressed={state.variant === variant}
            onClick={() => {
              editor.chain().focus().updateAttributes('callout', { variant }).run();
            }}
          >
            {CALLOUT_LABELS[variant]}
          </ContextButton>
        ))}
        <Divider />
        <ContextButton
          label="Remove callout box"
          danger
          onClick={() => {
            editor.chain().focus().lift('callout').run();
          }}
        >
          Remove box
        </ContextButton>
      </div>
    );
  }

  if (state.type === 'codeBlock') {
    return (
      <div role="toolbar" aria-label="Code block controls" className="le-cx" style={position}>
        <small>Language</small>
        {CODE_LANGUAGES.map(({ label, value }) => (
          <ContextButton
            key={value || 'plain'}
            label={label}
            pressed={(state.language ?? '') === value}
            onClick={() => {
              editor
                .chain()
                .focus()
                .updateAttributes('codeBlock', { language: value || null })
                .run();
            }}
          >
            {label}
          </ContextButton>
        ))}
        <Divider />
        <ContextButton
          label="Remove code block"
          danger
          onClick={() => {
            editor.chain().focus().toggleCodeBlock().run();
          }}
        >
          Remove code block
        </ContextButton>
      </div>
    );
  }

  return (
    <div role="group" aria-label="Table controls" className="le-cx" style={position}>
      <small>Table</small>
      <ContextButton
        label="Toggle table header row"
        pressed={state.hasHeader}
        onClick={() => {
          editor.chain().focus().toggleHeaderRow().run();
        }}
      >
        <span className="le-chk" aria-hidden="true">
          {state.hasHeader && <LessonIcon name="check" />}
        </span>
        Header row
      </ContextButton>
      <Divider />
      <ContextButton
        label="Add table row"
        onClick={() => {
          editor.chain().focus().addRowAfter().run();
        }}
      >
        <LessonIcon name="plus" />
        Row
      </ContextButton>
      <ContextButton
        label="Add table column"
        onClick={() => {
          editor.chain().focus().addColumnAfter().run();
        }}
      >
        <LessonIcon name="plus" />
        Column
      </ContextButton>
      <Divider />
      <ContextButton
        label="Remove table row"
        disabled={!state.canDeleteRow}
        onClick={() => {
          editor.chain().focus().deleteRow().run();
        }}
      >
        Remove row
      </ContextButton>
      <ContextButton
        label="Remove table column"
        disabled={!state.canDeleteColumn}
        onClick={() => {
          editor.chain().focus().deleteColumn().run();
        }}
      >
        Remove column
      </ContextButton>
      <ContextButton
        label="Delete table"
        danger
        onClick={() => {
          editor.chain().focus().deleteTable().run();
        }}
      >
        <LessonIcon name="trash" />
      </ContextButton>
    </div>
  );
}
