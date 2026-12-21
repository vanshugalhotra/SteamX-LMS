import { Node, mergeAttributes } from '@tiptap/core';
import CodeBlock from '@tiptap/extension-code-block';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import TextAlign from '@tiptap/extension-text-align';
import StarterKit from '@tiptap/starter-kit';
import { TextStyle } from '@tiptap/extension-text-style';

const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'paragraph (paragraph | bulletList | orderedList)*',
  defining: true,
  addAttributes() {
    return {
      variant: {
        default: 'note',
        parseHTML: (element) => element.getAttribute('data-callout'),
        renderHTML: (attributes: { variant?: string | null }) => ({
          'data-callout': attributes.variant,
        }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'aside[data-callout]', contentElement: '.lesson-callout-content' }];
  },
  renderHTML({ HTMLAttributes }) {
    const variant = String(HTMLAttributes['data-callout'] ?? 'note');
    const labels: Record<string, string> = {
      note: 'Note',
      tip: 'Tip',
      warning: 'Warning',
      objective: 'Objective',
    };
    const iconPaths: Record<string, ['circle' | 'path', Record<string, string>][]> = {
      note: [
        ['circle', { cx: '12', cy: '12', r: '9' }],
        ['path', { d: 'M12 11v5' }],
        ['path', { d: 'M12 8h.01' }],
      ],
      tip: [
        ['path', { d: 'M9 18h6' }],
        ['path', { d: 'M10 22h4' }],
        [
          'path',
          { d: 'M8.2 14.5A7 7 0 1 1 15.8 14.5c-.9.7-1.3 1.5-1.5 2.5h-4.6c-.2-1-.6-1.8-1.5-2.5Z' },
        ],
      ],
      warning: [
        [
          'path',
          { d: 'm10.3 3.9-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3.1l-8-14a2 2 0 0 0-3.4 0Z' },
        ],
        ['path', { d: 'M12 9v4' }],
        ['path', { d: 'M12 17h.01' }],
      ],
      objective: [
        ['circle', { cx: '12', cy: '12', r: '9' }],
        ['circle', { cx: '12', cy: '12', r: '5' }],
        ['circle', { cx: '12', cy: '12', r: '1' }],
      ],
    };
    return [
      'aside',
      mergeAttributes(HTMLAttributes, { class: 'lesson-callout' }),
      [
        'div',
        { class: 'lesson-callout-heading' },
        [
          'svg',
          {
            class: 'lesson-callout-icon',
            viewBox: '0 0 24 24',
            fill: 'none',
            stroke: 'currentColor',
            'stroke-width': '2',
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
            'aria-hidden': 'true',
          },
          ...(iconPaths[variant] ?? iconPaths.note),
        ],
        ['span', {}, labels[variant] ?? 'Note'],
      ],
      ['div', { class: 'lesson-callout-content' }, 0],
    ];
  },
});

const PaletteColor = Color.extend({
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          color: {
            default: null,
            parseHTML: (element: HTMLElement) => element.getAttribute('data-text-color'),
            renderHTML: (attributes: { color?: string | null }) =>
              attributes.color ? { 'data-text-color': attributes.color } : {},
          },
        },
      },
    ];
  },
});

// The backend requires a palette color on every highlight, so the shortcut and `==text==` input
// rule (which set no color) fall back to yellow instead of producing content that fails to save.
const PaletteHighlight = Highlight.extend({
  addAttributes() {
    return {
      color: {
        default: 'yellow',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-color'),
        renderHTML: (attributes: { color?: string | null }) =>
          attributes.color ? { 'data-color': attributes.color } : {},
      },
    };
  },
});

// The backend only accepts paragraphs and simple lists inside these nodes.
const CELL_CONTENT = 'paragraph (paragraph | bulletList | orderedList)*';
const SupportedTableHeader = TableHeader.extend({ content: CELL_CONTENT });
const SupportedTableCell = TableCell.extend({ content: CELL_CONTENT });
const SupportedTaskItem = TaskItem.extend({ content: 'paragraph' });

export const RICH_TEXT_EXTENSIONS = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    codeBlock: false,
    link: {
      openOnClick: false,
      autolink: false,
      protocols: ['http', 'https', 'mailto'],
      HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' },
    },
  }),
  CodeBlock,
  TextStyle,
  PaletteColor.configure({ types: ['textStyle'] }),
  PaletteHighlight.configure({ multicolor: true }),
  Subscript,
  Superscript,
  TextAlign.configure({
    types: ['heading', 'paragraph'],
    alignments: ['left', 'center', 'right', 'justify'],
  }),
  TaskList,
  SupportedTaskItem.configure({ nested: false }),
  Table.configure({ resizable: false }),
  TableRow,
  SupportedTableHeader,
  SupportedTableCell,
  Callout,
];

export const RICH_TEXT_CONTENT_CLASS =
  '[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 ' +
  '[&_ul[data-type=taskList]]:list-none [&_ul[data-type=taskList]]:pl-0 ' +
  '[&_ul[data-type=taskList]_li]:flex [&_ul[data-type=taskList]_li]:items-start [&_ul[data-type=taskList]_li]:gap-2 ' +
  '[&_ul[data-type=taskList]_label]:mt-1.5 [&_ul[data-type=taskList]_li>div]:min-w-0 [&_ul[data-type=taskList]_li>div]:flex-1 ' +
  '[&_blockquote]:border-l-4 [&_blockquote]:border-brand-line [&_blockquote]:pl-4 [&_blockquote]:text-gray-600 ' +
  '[&_code]:rounded [&_code]:bg-gray-100 [&_code]:px-1 ' +
  '[&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-gray-100 [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0 ' +
  '[&_hr]:my-4 [&_hr]:border-brand-line ' +
  '[&_.tableWrapper]:overflow-x-auto [&_table]:w-full [&_table]:border-collapse ' +
  '[&_th]:border [&_td]:border [&_th]:border-brand-line [&_td]:border-brand-line [&_th]:p-2 [&_td]:p-2 ' +
  '[&_th]:bg-brand-side [&_th]:text-left [&_th]:font-semibold [&_td]:align-top [&_th]:align-top ' +
  '[&_[data-text-color=gray]]:text-rt-gray [&_[data-text-color=red]]:text-rt-red [&_[data-text-color=orange]]:text-rt-orange [&_[data-text-color=green]]:text-rt-green [&_[data-text-color=blue]]:text-rt-blue ' +
  '[&_mark]:rounded-sm [&_mark]:px-0.5 [&_mark]:text-inherit [&_mark[data-color=yellow]]:bg-rt-mark-yellow [&_mark[data-color=green]]:bg-rt-mark-green [&_mark[data-color=pink]]:bg-rt-mark-pink ' +
  '[&_.lesson-callout]:my-3 [&_.lesson-callout]:rounded-xl [&_.lesson-callout]:border [&_.lesson-callout]:border-l-4 [&_.lesson-callout]:p-4 ' +
  '[&_.lesson-callout-heading]:mb-2 [&_.lesson-callout-heading]:flex [&_.lesson-callout-heading]:items-center [&_.lesson-callout-heading]:gap-2 [&_.lesson-callout-heading]:text-sm [&_.lesson-callout-heading]:font-semibold ' +
  '[&_.lesson-callout-icon]:size-4 [&_.lesson-callout-content]:min-w-0 ' +
  '[&_[data-callout=note]]:border-rt-note [&_[data-callout=note]]:bg-rt-note/10 ' +
  '[&_[data-callout=tip]]:border-rt-tip [&_[data-callout=tip]]:bg-rt-tip/10 ' +
  '[&_[data-callout=warning]]:border-rt-warning [&_[data-callout=warning]]:bg-rt-warning/10 ' +
  '[&_[data-callout=objective]]:border-rt-objective [&_[data-callout=objective]]:bg-rt-objective/10';
