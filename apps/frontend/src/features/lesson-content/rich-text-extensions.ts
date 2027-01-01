import { Node, mergeAttributes, type NodeConfig } from '@tiptap/core';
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
import { CodeHighlight } from './code-highlight';
import { MAX_LINK_LENGTH } from './content-options';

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
    // Icons and label colours match the lesson editor design; the label colour also tints the icon.
    const callouts: Record<string, { label: string; color: string; icon: string }> = {
      note: {
        label: 'Note',
        color: '#1d6b5b',
        icon: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6h.01"/>',
      },
      tip: {
        label: 'Tip',
        color: '#8a5a00',
        icon: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
      },
      warning: {
        label: 'Warning',
        color: '#b53a24',
        icon: '<path d="M12 4 2.5 20h19zM12 10v4M12 17h.01"/>',
      },
      objective: {
        label: 'Learning objective',
        color: '#a3294f',
        icon: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
      },
    };
    const callout = callouts[variant] ?? callouts.note;
    const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${callout.color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${callout.icon}</svg>`;
    return [
      'aside',
      mergeAttributes(HTMLAttributes, { class: 'lesson-callout' }),
      [
        'div',
        { class: 'lesson-callout-heading' },
        [
          'img',
          {
            class: 'lesson-callout-icon',
            src: `data:image/svg+xml,${encodeURIComponent(icon)}`,
            alt: '',
          },
        ],
        ['span', {}, callout.label],
      ],
      ['div', { class: 'lesson-callout-content' }, 0],
    ];
  },
});

// Text colour is rendered as `data-text-color` with no `style`, which TextStyle alone does not parse.
const PaletteTextStyle = TextStyle.extend({
  parseHTML() {
    return [...(this.parent?.() ?? []), { tag: 'span[data-text-color]' }];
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
const CodeBlockWithLanguageLabel = CodeBlock.extend({
  addAttributes() {
    return {
      language: {
        default: null,
        rendered: false,
        // Our own HTML has `data-language`; other sources put a `language-*` class on <code>.
        parseHTML: (element: HTMLElement) => {
          const language =
            element.getAttribute('data-language') ??
            /(?:^|\s)language-(\S+)/.exec(element.querySelector('code')?.className ?? '')?.[1];
          return language && language !== 'plain' ? language : null;
        },
      },
    };
  },
  renderHTML({ node, HTMLAttributes }) {
    const language = typeof node.attrs.language === 'string' ? node.attrs.language : '';
    const languageLabels: Record<string, string> = {
      cpp: 'C++',
      html: 'HTML',
      java: 'Java',
      javascript: 'JavaScript',
      python: 'Python',
    };
    const label = languageLabels[language] ?? (language || 'Plain text');
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        class: 'lesson-code-block',
        'data-language': language || 'plain',
      }),
      ['div', { class: 'lesson-code-language', contenteditable: 'false' }, label],
      ['pre', {}, ['code', { class: language ? `language-${language}` : undefined }, 0]],
    ];
  },
  parseHTML() {
    return [
      {
        tag: 'div.lesson-code-block',
        preserveWhitespace: 'full',
        contentElement: (element: HTMLElement) => element.querySelector('code') ?? element,
      },
      {
        tag: 'pre',
        preserveWhitespace: 'full',
        contentElement: (element: HTMLElement) => element.querySelector('code') ?? element,
      },
    ];
  },
});

// The backend only accepts simple blocks in quotes and list items too.
const SUPPORTED_CONTENT: Partial<Record<string, string>> = {
  blockquote: '(paragraph | bulletList | orderedList)+',
  listItem: CELL_CONTENT,
};
// The backend rejects a list that starts at 0, so typing "0. " stays plain text.
const NO_ZERO_START: Partial<NodeConfig> = {
  addInputRules() {
    const rules = this.parent?.() ?? [];
    for (const rule of rules) rule.find = /^([1-9]\d*)\.\s$/;
    return rules;
  },
};
const SupportedStarterKit = StarterKit.extend({
  addExtensions() {
    return (this.parent?.() ?? []).map((extension) => {
      if (extension.name === 'orderedList') return extension.extend(NO_ZERO_START);
      const content = SUPPORTED_CONTENT[extension.name];
      return content ? extension.extend({ content }) : extension;
    });
  },
});

export const RICH_TEXT_EXTENSIONS = [
  SupportedStarterKit.configure({
    heading: { levels: [1, 2, 3] },
    codeBlock: false,
    link: {
      openOnClick: false,
      autolink: false,
      protocols: ['http', 'https', 'mailto'],
      // Stops a pasted address becoming a link with another protocol, such as ftp:.
      shouldAutoLink: (url) =>
        url.length <= MAX_LINK_LENGTH && !/^(?!https?:|mailto:)[a-z][a-z\d+.-]*:/i.test(url),
      HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' },
    },
  }),
  CodeBlockWithLanguageLabel,
  PaletteTextStyle,
  PaletteColor.configure({ types: ['textStyle'] }),
  PaletteHighlight.configure({ multicolor: true }),
  // The backend does not accept both on the same text.
  Subscript.extend({ excludes: 'superscript' }),
  Superscript.extend({ excludes: 'subscript' }),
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
  CodeHighlight,
];

// Visual rules live in lesson-content.css, shared by the editor and the student view.
export const RICH_TEXT_CONTENT_CLASS = 'lesson-rich-text';
