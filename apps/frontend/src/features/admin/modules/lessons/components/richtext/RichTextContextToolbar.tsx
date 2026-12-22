import { useEffect, useState, type RefObject, type ReactNode } from 'react';
import {
  BetweenHorizontalStart,
  BetweenVerticalStart,
  Check,
  Info,
  Lightbulb,
  Rows3,
  Target,
  Trash2,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { useEditorState, type Editor } from '@tiptap/react';
import { CALLOUT_VARIANTS } from '@/components/lesson-content/content-options';

const CALLOUT_ICONS: Record<(typeof CALLOUT_VARIANTS)[number], LucideIcon> = {
  note: Info,
  tip: Lightbulb,
  warning: TriangleAlert,
  objective: Target,
};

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
      aria-pressed={pressed}
      disabled={disabled}
      className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium outline-none hover:bg-brand-side focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 ${
        danger ? 'text-danger' : 'text-brand-navy'
      } ${pressed ? 'bg-brand-side' : ''}`}
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function RichTextContextToolbar({
  editor,
  containerRef,
  disabled,
}: {
  editor: Editor;
  containerRef: RefObject<HTMLDivElement | null>;
  disabled: boolean;
}) {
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
        left: Math.max(8, nodeRect.left - containerRect.left),
        top: Math.max(0, nodeRect.top - containerRect.top - 44),
      });
    });
    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [containerRef, disabled, editor, state.pos, state.type]);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (disabled) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const callout = target.closest('.lesson-callout');
      if (!callout || target.closest('.lesson-callout-content')) return;
      const content = callout.querySelector('.lesson-callout-content');
      if (!content) return;
      editor.commands.setTextSelection(editor.view.posAtDOM(content, 0));
    };
    editor.view.dom.addEventListener('click', handleClick);
    return () => {
      editor.view.dom.removeEventListener('click', handleClick);
    };
  }, [disabled, editor]);

  if (disabled || !state.type || !position) return null;

  if (state.type === 'callout') {
    return (
      <div
        role="toolbar"
        aria-label="Callout controls"
        className="absolute z-20 flex max-w-[calc(100%-1rem)] flex-wrap items-center gap-0.5 rounded-2xl border border-brand-line bg-white p-1.5 shadow-xl"
        style={position}
      >
        <span className="px-2 text-[10px] font-semibold text-gray-500">Callout</span>
        {CALLOUT_VARIANTS.map((variant) => {
          const Icon = CALLOUT_ICONS[variant];
          return (
            <ContextButton
              key={variant}
              label={
                variant === 'objective'
                  ? 'Learning objective'
                  : variant[0].toUpperCase() + variant.slice(1)
              }
              pressed={state.variant === variant}
              onClick={() => {
                editor.chain().focus().updateAttributes('callout', { variant }).run();
              }}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {variant === 'objective'
                ? 'Learning objective'
                : variant[0].toUpperCase() + variant.slice(1)}
            </ContextButton>
          );
        })}
        <span className="mx-1 h-5 w-px bg-brand-line" aria-hidden="true" />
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
      <div
        role="toolbar"
        aria-label="Code block controls"
        className="absolute z-20 flex max-w-[calc(100%-1rem)] flex-wrap items-center gap-0.5 rounded-2xl border border-brand-line bg-white p-1.5 shadow-xl"
        style={position}
      >
        <span className="px-2 text-[10px] font-semibold text-gray-500">Language</span>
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
        <span className="mx-1 h-5 w-px bg-brand-line" aria-hidden="true" />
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
    <div
      role="group"
      aria-label="Table controls"
      className="absolute z-20 flex max-w-[calc(100%-1rem)] flex-wrap items-center gap-0.5 rounded-2xl border border-brand-line bg-white p-1.5 shadow-xl"
      style={position}
    >
      <span className="px-2 text-[10px] font-semibold text-gray-500">Table</span>
      <ContextButton
        label="Toggle table header row"
        pressed={state.hasHeader}
        onClick={() => {
          editor.chain().focus().toggleHeaderRow().run();
        }}
      >
        <span
          aria-hidden="true"
          className={`grid size-4 place-items-center rounded ${state.hasHeader ? 'bg-brand-secondary text-brand-navy' : 'border border-brand-line'}`}
        >
          {state.hasHeader && <Check className="size-3" />}
        </span>
        Header row
      </ContextButton>
      <span className="mx-1 h-5 w-px bg-brand-line" aria-hidden="true" />
      <ContextButton
        label="Add table row"
        onClick={() => {
          editor.chain().focus().addRowAfter().run();
        }}
      >
        <BetweenHorizontalStart className="size-3.5" aria-hidden="true" />
        Row
      </ContextButton>
      <ContextButton
        label="Add table column"
        onClick={() => {
          editor.chain().focus().addColumnAfter().run();
        }}
      >
        <BetweenVerticalStart className="size-3.5" aria-hidden="true" />
        Column
      </ContextButton>
      <span className="mx-1 h-5 w-px bg-brand-line" aria-hidden="true" />
      <ContextButton
        label="Remove table row"
        disabled={!state.canDeleteRow}
        danger
        onClick={() => {
          editor.chain().focus().deleteRow().run();
        }}
      >
        <Rows3 className="size-3.5" aria-hidden="true" />
        Remove row
      </ContextButton>
      <ContextButton
        label="Remove table column"
        disabled={!state.canDeleteColumn}
        danger
        onClick={() => {
          editor.chain().focus().deleteColumn().run();
        }}
      >
        <BetweenVerticalStart className="size-3.5" aria-hidden="true" />
        Remove column
      </ContextButton>
      <ContextButton
        label="Delete table"
        danger
        onClick={() => {
          editor.chain().focus().deleteTable().run();
        }}
      >
        <Trash2 className="size-3.5" aria-hidden="true" />
      </ContextButton>
    </div>
  );
}
