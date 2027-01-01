// The server rejects the whole lesson for one unsupported node or attribute.
import { Editor, type JSONContent } from '@tiptap/core';
import { afterEach, expect, it } from 'vitest';
import { RICH_TEXT_EXTENSIONS } from '@/features/lesson-content/rich-text-extensions';
import { cleanPasted } from './paste';

const editors: Editor[] = [];

const createEditor = (content: string | JSONContent = '') => {
  const editor = new Editor({
    extensions: RICH_TEXT_EXTENSIONS,
    content,
    editorProps: { transformPasted: cleanPasted },
  });
  editors.push(editor);
  return editor;
};

// A live editor's timers can fire after jsdom is gone, which fails the whole run.
afterEach(() => {
  for (const editor of editors.splice(0)) editor.destroy();
});

/** Everything the server allows directly inside a quote or a list item. */
const SIMPLE_BLOCKS = ['paragraph', 'bulletList', 'orderedList'];

/** Node types found directly inside any quote or list item. */
function nestedTypes(node: JSONContent): string[] {
  const children = node.content ?? [];
  const own =
    node.type === 'blockquote' || node.type === 'listItem'
      ? children.map((child) => child.type ?? '')
      : [];
  return [...own, ...children.flatMap(nestedTypes)];
}

const paste = (editor: Editor, html: string) => {
  editor.view.pasteHTML(html, new Event('paste') as ClipboardEvent);
  return JSON.stringify(editor.getJSON());
};

it('removes what the server rejects from pasted content', () => {
  const editor = createEditor();
  const json = paste(
    editor,
    '<p><a href="https://a.com/" title="t">ok</a> <a href="/wiki">relative</a></p>' +
      '<ol type="1" start="0"><li><p>item</p><h2>inner</h2></li></ol>' +
      '<pre><code class="language-JSON">x</code></pre>' +
      '<table><tr><td colspan="2" colwidth="90,90">cell</td></tr></table>',
  );

  expect(json).toContain('"href":"https://a.com/"');
  expect(json).toContain('"language":"json"');
  expect(json).not.toMatch(/"title":"t"|\/wiki|"type":"1"|"start":0|"colspan":2|\[90/);
  expect(SIMPLE_BLOCKS).toEqual(expect.arrayContaining(nestedTypes(editor.getJSON())));
});

it('does not let toolbar commands build what the server rejects', () => {
  const quote = createEditor('<blockquote><p>a</p></blockquote>');
  quote.commands.setTextSelection(3);
  quote.commands.setHeading({ level: 2 });
  quote.commands.toggleCodeBlock();
  expect(SIMPLE_BLOCKS).toEqual(expect.arrayContaining(nestedTypes(quote.getJSON())));

  const list = createEditor('<ul><li><p>a</p></li></ul>');
  list.commands.setTextSelection(4);
  list.commands.setHorizontalRule();
  list.commands.insertTable();
  expect(SIMPLE_BLOCKS).toEqual(expect.arrayContaining(nestedTypes(list.getJSON())));

  const marks = createEditor('<p>a</p>');
  marks.commands.selectAll();
  marks.commands.toggleSuperscript();
  marks.commands.toggleSubscript();
  expect(marks.getJSON().content[0].content?.[0].marks).toEqual([{ type: 'subscript' }]);
});

it('keeps text colour and code language through copy and paste', () => {
  const source = createEditor({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'red', marks: [{ type: 'textStyle', attrs: { color: 'red' } }] },
        ],
      },
      {
        type: 'codeBlock',
        attrs: { language: 'python' },
        content: [{ type: 'text', text: 'x = 1' }],
      },
    ],
  });
  source.commands.selectAll();
  const { dom } = source.view.serializeForClipboard(source.state.selection.content());

  const json = paste(createEditor(), dom.innerHTML);

  expect(json).toContain('"color":"red"');
  expect(json).toContain('"language":"python"');
});

it('does not start a numbered list at 0 when "0. " is typed', () => {
  const type = (marker: string) => {
    const editor = createEditor();
    editor.commands.insertContent(marker);
    const end = editor.state.selection.from;
    editor.view.someProp('handleTextInput', (handle) =>
      handle(editor.view, end, end, ' ', () => editor.state.tr),
    );
    return editor.getJSON().content[0];
  };

  expect(type('3.')).toMatchObject({ type: 'orderedList', attrs: { start: 3 } });
  expect(type('0.').type).toBe('paragraph');
});
