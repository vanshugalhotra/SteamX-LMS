// Lesson text editor: toolbar, context bar and the "/" quick-insert menu around one TipTap editor.
import { Fragment, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { ChainedCommands, Editor, JSONContent } from '@tiptap/react';
import { EditorContent, useEditor } from '@tiptap/react';
import { ReplaceStep, type Transform } from '@tiptap/pm/transform';
import { LessonIcon, type LessonIconName } from '@/features/lesson-content/lesson-icons';
import { BLOCK_META, newHintBlock } from '../../model/blocks';
import type { BlockType, LessonContentBlock } from '../../model/types';
import {
  RICH_TEXT_CONTENT_CLASS,
  RICH_TEXT_EXTENSIONS,
} from '@/features/lesson-content/rich-text-extensions';
import { cleanPasted } from './paste';
import { RichTextContextToolbar } from './RichTextContextToolbar';
import { RichTextToolbar } from './RichTextToolbar';
import { TOOLBAR_ITEMS } from './toolbar-config';

/** Where the editor sits; blocks can only be added below a top-level text block. */
export type RichTextPlacement = 'top' | 'column' | 'accordion';

// The slash menu hides itself when a long query matches nothing (the author is just typing).
const MAX_UNMATCHED_QUERY = 10;
const MENU_GAP = 6;

interface SlashState {
  from: number;
  to: number;
  query: string;
}

interface SlashItem {
  group: 'format' | 'block';
  label: string;
  description: string;
  keywords: string;
  /** Short text tile (H1) instead of an icon. */
  tile?: string;
  icon: LessonIconName;
  /** CSS colour for the icon tile. */
  tone?: string;
  run?: (chain: ChainedCommands) => ChainedCommands;
  createBlock?: () => LessonContentBlock;
}

const createBlock = (type: BlockType) => () => {
  const create = BLOCK_META[type]?.create;
  if (!create) throw new Error(`No creator for ${type}`);
  return create();
};

const format = (
  label: string,
  description: string,
  keywords: string,
  icon: LessonIconName,
  run: SlashItem['run'],
  extra: Partial<SlashItem> = {},
): SlashItem => ({ group: 'format', label, description, keywords, icon, run, ...extra });

/** A slash item with the same name, icon and command as its toolbar button. */
const fromToolbar = (key: keyof typeof TOOLBAR_ITEMS, description: string, keywords: string) => {
  const { label, icon, run } = TOOLBAR_ITEMS[key];
  return format(label, description, keywords, icon, run);
};

const SLASH_ITEMS: SlashItem[] = [
  format(
    'Heading 1',
    'Large section title',
    'heading title h1 large',
    'text',
    (c) => c.setHeading({ level: 1 }),
    { tile: 'H1' },
  ),
  format(
    'Heading 2',
    'Medium section title',
    'heading subheading h2',
    'text',
    (c) => c.setHeading({ level: 2 }),
    { tile: 'H2' },
  ),
  format(
    'Heading 3',
    'Small section title',
    'heading h3 small',
    'text',
    (c) => c.setHeading({ level: 3 }),
    { tile: 'H3' },
  ),
  fromToolbar('bulletList', 'Simple bulleted list', 'bullet list unordered'),
  fromToolbar('orderedList', 'Steps in order', 'numbered ordered list steps'),
  fromToolbar(
    'taskList',
    'For display only. Student ticks are not saved.',
    'checklist materials needed check',
  ),
  format(
    'Note',
    'Callout box',
    'callout note box info',
    'callout',
    (c) => c.wrapIn('callout', { variant: 'note' }),
    { tone: 'var(--lx-t5)' },
  ),
  format(
    'Tip',
    'Callout box',
    'callout tip',
    'callout',
    (c) => c.wrapIn('callout', { variant: 'tip' }),
    { tone: 'var(--lx-y5)' },
  ),
  format(
    'Warning',
    'Callout box',
    'callout warning caution danger safety',
    'callout',
    (c) => c.wrapIn('callout', { variant: 'warning' }),
    { tone: 'var(--lx-c5)' },
  ),
  format(
    'Learning objective',
    'Callout box',
    'callout learning objective goal outcome',
    'callout',
    (c) => c.wrapIn('callout', { variant: 'objective' }),
    { tone: 'var(--lx-m5)' },
  ),
  fromToolbar('quote', 'Quoted text', 'quote blockquote citation'),
  fromToolbar('codeBlock', 'Code with syntax colours', 'code snippet program python javascript'),
  fromToolbar('table', 'Rows and columns', 'table grid rows columns'),
  fromToolbar('divider', 'Horizontal line', 'divider line rule separator'),
  {
    group: 'block',
    label: 'Text block',
    description: 'New rich text block',
    keywords: 'text paragraph block',
    icon: 'text',
    createBlock: createBlock('RICH_TEXT'),
  },
  {
    group: 'block',
    label: 'Image',
    description: 'From Asset Library',
    keywords: 'image picture photo',
    icon: 'image',
    tone: 'var(--lx-c5)',
    createBlock: createBlock('IMAGE'),
  },
  {
    group: 'block',
    label: 'Video',
    description: 'From Asset Library',
    keywords: 'video clip movie',
    icon: 'video',
    tone: 'var(--lx-m5)',
    createBlock: createBlock('VIDEO'),
  },
  {
    group: 'block',
    label: 'PDF',
    description: 'Document or worksheet',
    keywords: 'pdf document file worksheet',
    icon: 'pdf',
    tone: 'var(--lx-y5)',
    createBlock: createBlock('PDF'),
  },
  {
    group: 'block',
    label: 'Accordion',
    description: 'Collapsible section',
    keywords: 'accordion collapse expand toggle',
    icon: 'accordion',
    tone: 'var(--lx-t5)',
    createBlock: createBlock('ACCORDION'),
  },
  {
    group: 'block',
    label: 'Hint / Reveal answer',
    description: 'Self-check question',
    keywords: 'hint reveal answer self check quiz',
    icon: 'hint',
    tone: 'var(--lx-t5)',
    createBlock: newHintBlock,
  },
  {
    group: 'block',
    label: 'Two columns',
    description: 'One block on each side',
    keywords: 'columns layout two side split',
    icon: 'columns',
    createBlock: createBlock('TWO_COLUMN'),
  },
];

const GROUP_TITLES = { format: 'Format text', block: 'Add a block below' } as const;

function blockUnavailableReason(placement: RichTextPlacement, canInsert: boolean) {
  if (placement === 'accordion') return 'Not inside an accordion';
  if (placement === 'column') return 'Each column holds one block';
  return canInsert ? '' : 'The lesson is full';
}

function findSlashItems(query: string) {
  const search = query.trim().toLowerCase();
  return SLASH_ITEMS.filter((item) =>
    `${item.label} ${item.keywords}`.toLowerCase().includes(search),
  );
}

function typedSlash(transaction: Transform) {
  return transaction.steps.some(
    (step) =>
      step instanceof ReplaceStep &&
      step.slice.content.textBetween(0, step.slice.content.size) === '/',
  );
}

function caretRect(editor: Editor, pos: number) {
  try {
    return editor.view.coordsAtPos(pos);
  } catch {
    // Environments without layout (tests) cannot measure text; anchor to the editor instead.
    return editor.view.dom.getBoundingClientRect();
  }
}

/** `initialValue` is only read on mount; the editor owns the document afterwards. */
export function RichTextEditor({
  initialValue,
  onChange,
  editable,
  label = 'Lesson text',
  placement = 'top',
  onInsertBlock,
}: {
  initialValue: JSONContent;
  onChange: (doc: JSONContent) => void;
  editable: boolean;
  label?: string;
  placement?: RichTextPlacement;
  /** Adds a block right after this one; slash-menu block items are disabled without it. */
  onInsertBlock?: (block: LessonContentBlock) => void;
}) {
  const [slash, setSlash] = useState<SlashState | null>(null);
  const [menuPosition, setMenuPosition] = useState<{ left: number; top: number } | null>(null);
  const [slashIndex, setSlashIndex] = useState(-1);
  const slashRef = useRef<SlashState | null>(null);
  const slashIndexRef = useRef(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<Editor | null>(null);
  const menuId = useId();
  const blockReason = blockUnavailableReason(placement, Boolean(onInsertBlock));

  const isDisabled = (item: SlashItem) => item.group === 'block' && blockReason !== '';
  const firstEnabled = (items: SlashItem[]) => items.findIndex((item) => !isDisabled(item));

  const setIndex = (index: number) => {
    slashIndexRef.current = index;
    setSlashIndex(index);
  };

  const setSlashState = (next: SlashState | null) => {
    if (next && slashRef.current?.query !== next.query)
      setIndex(firstEnabled(findSlashItems(next.query)));
    slashRef.current = next;
    setSlash(next);
    if (!next) {
      setIndex(-1);
      setMenuPosition(null);
    }
  };

  /** Only typing "/" opens the menu; other changes update or close an open one. */
  const updateSlash = (current: Editor | null, opening = false) => {
    if (!opening && !slashRef.current) return;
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
    const match = /(?:^|\s)\/([\w-]*)$/u.exec(before.replace(/\u00a0/g, ' '));
    if (
      !match ||
      (match[1].length > MAX_UNMATCHED_QUERY && findSlashItems(match[1]).length === 0)
    ) {
      setSlashState(null);
      return;
    }
    const from = $from.start() + match.index + match[0].lastIndexOf('/');
    if (!opening && from !== slashRef.current?.from) {
      setSlashState(null);
      return;
    }
    const caret = caretRect(current, from);
    setMenuPosition({ left: caret.left, top: caret.bottom + MENU_GAP });
    setSlashState({ from, to: selection.from, query: match[1] });
  };

  const applySlashItem = (item: SlashItem, current: Editor, range: SlashState) => {
    if (isDisabled(item)) return;
    setSlashState(null);
    const chain = current.chain().focus().deleteRange({ from: range.from, to: range.to });
    if (item.run) {
      item.run(chain).run();
      return;
    }
    chain.run();
    // Drop the line the author typed "/" on when it is now empty, unless it is the only line.
    const { $from } = current.state.selection;
    if ($from.depth === 1 && !$from.parent.textContent && current.state.doc.childCount > 1) {
      current.commands.deleteNode($from.parent.type.name);
    }
    if (item.createBlock) onInsertBlock?.(item.createBlock());
  };

  const editor = useEditor({
    extensions: RICH_TEXT_EXTENSIONS,
    content: initialValue,
    editable,
    editorProps: {
      attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': label },
      transformPasted: cleanPasted,
      handleKeyDown: (_view, event) => {
        const current = slashRef.current;
        const currentEditor = editorRef.current;
        if (!current || !currentEditor) return false;
        const items = findSlashItems(current.query);
        if (event.key === 'Escape') {
          // The text stays: it may be a path or a command that belongs to the lesson.
          setSlashState(null);
          return true;
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          const step = event.key === 'ArrowDown' ? 1 : -1;
          // Step past disabled items, at most one full lap.
          const count = items.length;
          const next = items
            .map(
              (_, offset) => (slashIndexRef.current + step * (offset + 1) + count * count) % count,
            )
            .find((index) => !isDisabled(items[index]));
          // With nothing to choose, the arrows move the caret as usual.
          if (next === undefined) return false;
          event.preventDefault();
          setIndex(next);
          return true;
        }
        if ((event.key === 'Enter' || event.key === 'Tab') && slashIndexRef.current >= 0) {
          const item = items.at(slashIndexRef.current);
          if (!item) return false;
          event.preventDefault();
          applySlashItem(item, currentEditor, current);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: current, transaction }) => {
      onChange(current.getJSON());
      updateSlash(current, typedSlash(transaction));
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

  const slashItems = useMemo(() => (slash ? findSlashItems(slash.query) : []), [slash]);

  // Keep the menu on screen: flip above the caret when there is no room below.
  useEffect(() => {
    const menu = menuRef.current;
    if (!menu || !menuPosition) return;
    const rect = menu.getBoundingClientRect();
    if (rect.bottom > window.innerHeight - 8) {
      menu.style.top = `${String(Math.max(8, menuPosition.top - MENU_GAP * 2 - rect.height - 18))}px`;
    }
    menu.style.left = `${String(Math.max(8, Math.min(menuPosition.left, window.innerWidth - rect.width - 8)))}px`;
    menu.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [menuPosition, slashIndex, slashItems]);

  useEffect(() => {
    const dom = editor.view.dom;
    if (editable && slash) {
      dom.setAttribute('aria-controls', menuId);
      if (slashIndex >= 0 && slashItems[slashIndex]) {
        dom.setAttribute('aria-activedescendant', `${menuId}-item-${String(slashIndex)}`);
      } else {
        dom.removeAttribute('aria-activedescendant');
      }
    } else {
      dom.removeAttribute('aria-controls');
      dom.removeAttribute('aria-activedescendant');
    }
  }, [editor, editable, slash, slashIndex, slashItems, menuId]);

  const touch =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

  return (
    <div ref={containerRef} className="relative">
      <RichTextToolbar editor={editor} disabled={!editable} />
      <RichTextContextToolbar editor={editor} containerRef={containerRef} disabled={!editable} />
      <EditorContent editor={editor} className={RICH_TEXT_CONTENT_CLASS} />
      {placement === 'top' && (
        <p className="le-sh2">
          <kbd>/</kbd>Type / on a new line for headings, lists, callouts, tables or a new block
        </p>
      )}
      {editable && slash && menuPosition && (
        <div
          ref={menuRef}
          id={menuId}
          role="listbox"
          aria-label="Quick insert"
          className="lesson-ui le-slm"
          style={{ left: menuPosition.left, top: menuPosition.top }}
          onMouseDown={(event) => {
            event.preventDefault();
          }}
        >
          {slashItems.length === 0 ? (
            <p className="le-slm-none">No matches for “{slash.query}”</p>
          ) : (
            slashItems.map((item, index) => {
              const disabled = isDisabled(item);
              return (
                <Fragment key={item.label}>
                  {item.group !== slashItems[index - 1]?.group && (
                    <h5 role="presentation" className="le-h5">
                      {GROUP_TITLES[item.group]}
                    </h5>
                  )}
                  <button
                    id={`${menuId}-item-${String(index)}`}
                    type="button"
                    role="option"
                    aria-selected={index === slashIndex}
                    disabled={disabled}
                    className="le-slm-it"
                    style={item.tone ? ({ '--k': item.tone } as CSSProperties) : undefined}
                    onClick={() => {
                      applySlashItem(item, editor, slash);
                    }}
                  >
                    <span className="le-tp">{item.tile ?? <LessonIcon name={item.icon} />}</span>
                    <span>
                      <b>{item.label}</b>
                      <small>{disabled ? blockReason : item.description}</small>
                    </span>
                  </button>
                </Fragment>
              );
            })
          )}
          <div className="le-slm-foot">
            {touch ? (
              'Tap an item to insert'
            ) : (
              <>
                <kbd>↑</kbd>
                <kbd>↓</kbd> to move · <kbd>Enter</kbd> to insert · <kbd>Esc</kbd> to close
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
