import { Editor, type JSONContent } from '@tiptap/core';
import { afterEach, expect, it } from 'vitest';
import { RICH_TEXT_EXTENSIONS } from './rich-text-extensions';

const NODES = new Set([
  'paragraph',
  'heading',
  'bulletList',
  'orderedList',
  'listItem',
  'blockquote',
  'codeBlock',
  'horizontalRule',
  'callout',
  'taskList',
  'taskItem',
  'table',
  'tableRow',
  'tableHeader',
  'tableCell',
  'hardBreak',
  'text',
]);
const MARKS = new Set([
  'bold',
  'italic',
  'underline',
  'strike',
  'code',
  'link',
  'superscript',
  'subscript',
  'highlight',
  'textStyle',
]);

const cell = (type: 'tableHeader' | 'tableCell', text: string): JSONContent => ({
  type,
  attrs: { colspan: 1, rowspan: 1 },
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

const DOC: JSONContent = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      attrs: { textAlign: 'center' },
      content: [
        {
          type: 'text',
          text: 'Colored',
          marks: [
            { type: 'textStyle', attrs: { color: 'orange' } },
            { type: 'highlight', attrs: { color: 'green' } },
          ],
        },
      ],
    },
    {
      type: 'callout',
      attrs: { variant: 'objective' },
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Goal' }] }],
    },
    {
      type: 'taskList',
      content: [
        {
          type: 'taskItem',
          attrs: { checked: true },
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Wire it' }] }],
        },
      ],
    },
    {
      type: 'table',
      content: [
        { type: 'tableRow', content: [cell('tableHeader', 'A'), cell('tableHeader', 'B')] },
        { type: 'tableRow', content: [cell('tableCell', '1'), cell('tableCell', '2')] },
      ],
    },
    { type: 'codeBlock', attrs: { language: 'cpp' }, content: [{ type: 'text', text: 'int x;' }] },
  ],
};

const editors: Editor[] = [];

function createEditor(content: string | JSONContent) {
  const editor = new Editor({ extensions: RICH_TEXT_EXTENSIONS, content });
  editors.push(editor);
  return editor;
}

// ProseMirror schedules a 20ms DOM flush on updates. A live editor whose timer fires after
// jsdom is torn down throws "document is not defined"; a destroyed one skips the flush.
afterEach(() => {
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

function collect(node: JSONContent, found: { nodes: Set<string>; marks: Set<string> }) {
  if (node.type) found.nodes.add(node.type);
  node.marks?.forEach((mark) => found.marks.add(mark.type));
  node.content?.forEach((child) => {
    collect(child, found);
  });
  return found;
}

it('keeps palette values, callouts, checklists, tables and code through a save/reload cycle', () => {
  const first = createEditor(DOC);
  const html = first.getHTML();
  // Saved lessons reload from JSON, so the stored attributes must come back unchanged.
  const reloaded = createEditor(JSON.parse(JSON.stringify(first.getJSON())) as JSONContent);

  expect(html).toContain('data-text-color="orange"');
  expect(html).toContain('data-color="green"');
  expect(html).toContain('data-callout="objective"');
  expect(html).toContain('lesson-callout-icon');
  expect(html).toContain('Objective');
  expect(html).toContain('data-checked="true"');
  expect(html).toContain('<th');
  expect(reloaded.getJSON()).toEqual(first.getJSON());
});

it('only emits nodes and marks the backend whitelist accepts', () => {
  const found = collect(createEditor(DOC).getJSON(), { nodes: new Set(), marks: new Set() });
  found.nodes.delete('doc');
  expect([...found.nodes].filter((type) => !NODES.has(type))).toEqual([]);
  expect([...found.marks].filter((type) => !MARKS.has(type))).toEqual([]);
});

it('never produces a highlight without a palette color', () => {
  const editor = createEditor({
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Mark me' }] }],
  });
  editor.chain().selectAll().toggleHighlight().run();
  expect(editor.getJSON()).toMatchObject({
    content: [{ content: [{ marks: [{ type: 'highlight', attrs: { color: 'yellow' } }] }] }],
  });
});

it('restricts table cells and checklist items to content the backend accepts', () => {
  const editor = createEditor(DOC);
  const { schema } = editor;
  const paragraph = schema.nodes.paragraph.create();
  const heading = schema.nodes.heading.create({ level: 2 });
  expect(
    schema.nodes.tableCell.validContent(schema.nodes.tableCell.create(null, heading).content),
  ).toBe(false);
  expect(
    schema.nodes.taskItem.validContent(schema.nodes.taskItem.create(null, heading).content),
  ).toBe(false);
  expect(
    schema.nodes.tableCell.validContent(schema.nodes.tableCell.create(null, paragraph).content),
  ).toBe(true);
});
