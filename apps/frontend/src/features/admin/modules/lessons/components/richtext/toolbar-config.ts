import type { ChainedCommands, Editor } from '@tiptap/react';
import type { LessonIconName } from '@/components/lesson-content/lesson-icons';

export interface ToolbarItem {
  label: string;
  icon: LessonIconName;
  /** Arguments for editor.isActive(); leave out for actions without an on/off state. */
  active?: [name: string, attrs?: Record<string, unknown>];
  /** The item is unavailable when this returns false (undo/redo). */
  can?: (editor: Editor) => boolean;
  run: (chain: ChainedCommands) => ChainedCommands;
}

const tool = (
  label: string,
  icon: LessonIconName,
  run: ToolbarItem['run'],
  extra: Partial<ToolbarItem> = {},
): ToolbarItem => ({ label, icon, run, ...extra });

const TABLE = { rows: 2, cols: 3, withHeaderRow: true };

export const TOOLBAR_ITEMS = {
  undo: tool('Undo', 'undo', (c) => c.undo(), { can: (e) => e.can().undo() }),
  redo: tool('Redo', 'redo', (c) => c.redo(), { can: (e) => e.can().redo() }),
  bold: tool('Bold', 'bold', (c) => c.toggleBold(), { active: ['bold'] }),
  italic: tool('Italic', 'italic', (c) => c.toggleItalic(), { active: ['italic'] }),
  underline: tool('Underline', 'underline', (c) => c.toggleUnderline(), {
    active: ['underline'],
  }),
  strike: tool('Strikethrough', 'strike', (c) => c.toggleStrike(), { active: ['strike'] }),
  superscript: tool('Superscript', 'superscript', (c) => c.toggleSuperscript(), {
    active: ['superscript'],
  }),
  subscript: tool('Subscript', 'subscript', (c) => c.toggleSubscript(), {
    active: ['subscript'],
  }),
  inlineCode: tool('Inline code', 'code', (c) => c.toggleCode(), { active: ['code'] }),
  clear: tool('Clear formatting', 'clearFormat', (c) => c.unsetAllMarks().clearNodes()),
  bulletList: tool('Bullet list', 'bulletList', (c) => c.toggleBulletList(), {
    active: ['bulletList'],
  }),
  orderedList: tool('Numbered list', 'orderedList', (c) => c.toggleOrderedList(), {
    active: ['orderedList'],
  }),
  taskList: tool('Checklist', 'checklist', (c) => c.toggleTaskList(), { active: ['taskList'] }),
  quote: tool('Quote', 'quote', (c) => c.toggleBlockquote(), { active: ['blockquote'] }),
  codeBlock: tool('Code block', 'code', (c) => c.toggleCodeBlock(), { active: ['codeBlock'] }),
  table: tool('Table', 'table', (c) => c.insertTable(TABLE)),
  divider: tool('Divider', 'divider', (c) => c.setHorizontalRule()),
} satisfies Record<string, ToolbarItem>;

export const ALIGNMENTS = [
  { label: 'Align left', value: 'left', icon: 'alignLeft' },
  { label: 'Align centre', value: 'center', icon: 'alignCenter' },
  { label: 'Align right', value: 'right', icon: 'alignRight' },
  { label: 'Justify', value: 'justify', icon: 'alignJustify' },
] as const satisfies readonly { label: string; value: string; icon: LessonIconName }[];

export const TEXT_STYLES = [
  { value: 'p', label: 'Paragraph' },
  { value: '1', label: 'Heading 1' },
  { value: '2', label: 'Heading 2' },
  { value: '3', label: 'Heading 3' },
] as const;

export const CALLOUT_LABELS = {
  note: 'Note',
  tip: 'Tip',
  warning: 'Warning',
  objective: 'Learning objective',
} as const;

export const CALLOUT_ICONS = {
  note: 'info',
  tip: 'hint',
  warning: 'warning',
  objective: 'target',
} as const satisfies Record<keyof typeof CALLOUT_LABELS, LessonIconName>;

// Swatch colours for the palette names the backend stores; they match lesson-content.css.
export const TEXT_COLOR_SWATCHES = {
  gray: 'var(--color-neutral-600)',
  red: 'var(--color-danger)',
  orange: 'var(--color-accent-ink)',
  green: 'var(--color-success-ink)',
  blue: 'var(--color-primary)',
} as const;

export const HIGHLIGHT_SWATCHES = {
  yellow: 'var(--color-yellow-200)',
  green: 'var(--color-teal-200)',
  pink: 'var(--color-magenta-200)',
} as const;
