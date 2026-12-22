import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ChainedCommands, Editor, JSONContent } from '@tiptap/react';
import { EditorContent, useEditor } from '@tiptap/react';
import { RICH_TEXT_CONTENT_CLASS, RICH_TEXT_EXTENSIONS } from './extensions';
import { RichTextContextToolbar } from './RichTextContextToolbar';
import { RichTextToolbar } from './RichTextToolbar';

const CONTENT_CLASS =
  'min-h-32 px-4 py-4 text-sm leading-6 [&_.ProseMirror]:min-h-24 [&_.ProseMirror]:outline-none ' +
  '[&_h1]:text-2xl [&_h1]:font-bold [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:text-lg [&_h3]:font-semibold ' +
  '[&_a]:text-primary [&_a]:underline';

interface SlashState {
  from: number;
  to: number;
  query: string;
  left: number;
  top: number;
}

interface SlashCommand {
  label: string;
  description: string;
  keywords: string;
  run: (chain: ChainedCommands) => ChainedCommands;
}

const SLASH_COMMANDS: SlashCommand[] = [
  {
    label: 'Heading 1',
    description: 'Large section heading',
    keywords: 'heading title',
    run: (chain) => chain.toggleHeading({ level: 1 }),
  },
  {
    label: 'Heading 2',
    description: 'Medium section heading',
    keywords: 'heading subheading',
    run: (chain) => chain.toggleHeading({ level: 2 }),
  },
  {
    label: 'Heading 3',
    description: 'Small section heading',
    keywords: 'heading subheading',
    run: (chain) => chain.toggleHeading({ level: 3 }),
  },
  {
    label: 'Bullet list',
    description: 'Unordered list',
    keywords: 'list bullet',
    run: (chain) => chain.toggleBulletList(),
  },
  {
    label: 'Numbered list',
    description: 'Ordered steps',
    keywords: 'list ordered steps',
    run: (chain) => chain.toggleOrderedList(),
  },
  {
    label: 'Checklist',
    description: 'List with check marks',
    keywords: 'list task check',
    run: (chain) => chain.toggleTaskList(),
  },
  {
    label: 'Callout',
    description: 'Note for students',
    keywords: 'callout note box',
    run: (chain) => chain.wrapIn('callout', { variant: 'note' }),
  },
  {
    label: 'Tip callout',
    description: 'Helpful suggestion',
    keywords: 'callout tip',
    run: (chain) => chain.wrapIn('callout', { variant: 'tip' }),
  },
  {
    label: 'Warning callout',
    description: 'Important caution',
    keywords: 'callout warning safety',
    run: (chain) => chain.wrapIn('callout', { variant: 'warning' }),
  },
  {
    label: 'Objective callout',
    description: 'Learning objective',
    keywords: 'callout objective goal',
    run: (chain) => chain.wrapIn('callout', { variant: 'objective' }),
  },
  {
    label: 'Quote',
    description: 'Quoted text',
    keywords: 'quote blockquote',
    run: (chain) => chain.toggleBlockquote(),
  },
  {
    label: 'Code block',
    description: 'Preformatted code',
    keywords: 'code snippet',
    run: (chain) => chain.toggleCodeBlock(),
  },
  {
    label: 'Table',
    description: 'Table with a header row',
    keywords: 'table rows columns grid',
    run: (chain) => chain.insertTable({ rows: 2, cols: 3, withHeaderRow: true }),
  },
  {
    label: 'Divider',
    description: 'Horizontal divider',
    keywords: 'divider horizontal rule',
    run: (chain) => chain.setHorizontalRule(),
  },
];

function findSlashCommands(query: string) {
  const search = query.trim().toLowerCase();
  return SLASH_COMMANDS.filter((item) =>
    `${item.label} ${item.keywords}`.toLowerCase().includes(search),
  );
}

/** `initialValue` is only read on mount; the editor owns the document afterwards. */
export function RichTextEditor({
  initialValue,
  onChange,
  editable,
  label = 'Lesson text',
}: {
  initialValue: JSONContent;
  onChange: (doc: JSONContent) => void;
  editable: boolean;
  label?: string;
}) {
  const [slash, setSlash] = useState<SlashState | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const slashRef = useRef<SlashState | null>(null);
  const slashIndexRef = useRef(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const setSlashState = (next: SlashState | null) => {
    if (next && slashRef.current?.query !== next.query) {
      slashIndexRef.current = 0;
      setSlashIndex(0);
    }
    slashRef.current = next;
    setSlash(next);
    if (!next) {
      slashIndexRef.current = 0;
      setSlashIndex(0);
    }
  };

  const editorRef = useRef<Editor | null>(null);

  const updateSlash = (current: Editor | null) => {
    if (!current?.isEditable) {
      setSlashState(null);
      return;
    }
    const { selection } = current.state;
    const { $from } = selection;
    if (!selection.empty || $from.parent.type.name === 'codeBlock') {
      setSlashState(null);
      return;
    }
    const before = $from.parent.textBetween(0, $from.parentOffset, '\n', '\ufffc');
    const match = /(?:^|\s)\/([\w-]*)$/u.exec(before);
    if (!match) {
      setSlashState(null);
      return;
    }
    const slashOffset = match.index + match[0].lastIndexOf('/');
    const from = $from.start() + slashOffset;
    const editorRect = containerRef.current?.getBoundingClientRect();
    if (!editorRect) return;
    const position = current.view.domAtPos(from);
    const anchor =
      position.node instanceof HTMLElement ? position.node : position.node.parentElement;
    const caret = anchor?.getBoundingClientRect();
    setSlashState({
      from,
      to: selection.from,
      query: match[1],
      left: caret ? caret.left - editorRect.left : 8,
      top: caret ? caret.bottom - editorRect.top + 4 : 48,
    });
  };

  const editor = useEditor({
    extensions: RICH_TEXT_EXTENSIONS,
    content: initialValue,
    editable,
    editorProps: {
      attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': label },
      handleKeyDown: (_view, event) => {
        const current = slashRef.current;
        if (!current) return false;
        const items = findSlashCommands(current.query);
        if (event.key === 'Escape') {
          setSlashState(null);
          return true;
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          if (items.length) {
            const direction = event.key === 'ArrowDown' ? 1 : -1;
            const nextIndex = (slashIndexRef.current + direction + items.length) % items.length;
            slashIndexRef.current = nextIndex;
            setSlashIndex(nextIndex);
          }
          return true;
        }
        if (event.key === 'Enter' && items.length > 0) {
          event.preventDefault();
          const item = items[slashIndexRef.current] ?? items[0];
          const currentEditor = editorRef.current;
          if (!currentEditor) return false;
          setSlashState(null);
          item
            .run(currentEditor.chain().focus().deleteRange({ from: current.from, to: current.to }))
            .run();
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: current }) => {
      onChange(current.getJSON());
      updateSlash(current);
    },
    onSelectionUpdate: ({ editor: current }) => {
      updateSlash(current);
    },
    // Menu clicks keep focus in the editor (mousedown is prevented), so a blur means the author left.
    onBlur: () => {
      setSlashState(null);
    },
  });

  useEffect(() => {
    editorRef.current = editor;
    editor.setEditable(editable, false);
  }, [editor, editable]);

  const slashItems = useMemo(() => (slash ? findSlashCommands(slash.query) : []), [slash]);

  const applySlashCommand = (item: SlashCommand) => {
    if (!editable || !slash) return;
    const range = { from: slash.from, to: slash.to };
    setSlashState(null);
    item.run(editor.chain().focus().deleteRange(range)).run();
  };

  useEffect(() => {
    const dom = editor.view.dom;
    if (editable && slash) {
      dom.setAttribute('aria-controls', menuId);
      if (slashItems[slashIndex]) {
        dom.setAttribute('aria-activedescendant', `${menuId}-item-${String(slashIndex)}`);
      } else {
        dom.removeAttribute('aria-activedescendant');
      }
    } else {
      dom.removeAttribute('aria-controls');
      dom.removeAttribute('aria-activedescendant');
    }
  }, [editor, editable, slash, slashIndex, slashItems, menuId]);

  return (
    <div ref={containerRef} className="relative rounded-xl border border-brand-line bg-white">
      <RichTextToolbar editor={editor} disabled={!editable} />
      <RichTextContextToolbar editor={editor} containerRef={containerRef} disabled={!editable} />
      <EditorContent editor={editor} className={`${CONTENT_CLASS} ${RICH_TEXT_CONTENT_CLASS}`} />
      {editable && slash && (
        <div
          id={menuId}
          role="listbox"
          aria-label="Quick insert"
          className="absolute z-20 max-h-72 w-72 overflow-y-auto rounded-xl border border-brand-line bg-white p-2 shadow-xl"
          style={{ left: Math.max(0, slash.left), top: slash.top }}
        >
          {slashItems.length === 0 ? (
            <p className="px-3 py-2 text-xs text-gray-600">No matching commands.</p>
          ) : (
            slashItems.map((item, index) => (
              <button
                key={item.label}
                id={`${menuId}-item-${String(index)}`}
                type="button"
                role="option"
                aria-selected={index === slashIndex}
                className="flex w-full flex-col items-start rounded-lg px-3 py-2 text-left outline-none hover:bg-brand-side focus-visible:ring-2 focus-visible:ring-ring aria-selected:bg-brand-side"
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                onClick={() => {
                  applySlashCommand(item);
                }}
              >
                <span className="text-xs font-medium">{item.label}</span>
                <span className="text-[11px] text-gray-600">{item.description}</span>
              </button>
            ))
          )}
          <p className="px-3 py-2 text-[10px] text-gray-600">Use ↑/↓, Enter, or Esc</p>
        </div>
      )}
    </div>
  );
}
