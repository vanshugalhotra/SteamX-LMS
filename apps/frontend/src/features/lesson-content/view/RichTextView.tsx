import { useEffect } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import { RICH_TEXT_CONTENT_CLASS, RICH_TEXT_EXTENSIONS } from '../rich-text-extensions';
import { getDocument } from './lesson-block';

const COPIED_RESET_MS = 1600;

const COPY_ICON =
  '<svg class="lx-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9h11v11H9zM5 15H4V4h11v1"/></svg>';

/** Adds the student-only Copy button to each code block's language bar. */
function addCopyButtons(root: HTMLElement) {
  root.querySelectorAll('.lesson-code-language').forEach((bar) => {
    if (bar.querySelector('.lx-copy')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'lx-copy';
    button.innerHTML = `${COPY_ICON}<span>Copy</span>`;
    bar.append(button);
  });
}

function copyCode(button: HTMLElement) {
  const code = button.closest('.lesson-code-block')?.querySelector('code')?.textContent ?? '';
  const label = button.querySelector('span');
  void navigator.clipboard
    .writeText(code.replace(/\n$/, ''))
    .then(() => {
      button.dataset.done = '';
      if (label) label.textContent = 'Copied';
      setTimeout(() => {
        delete button.dataset.done;
        if (label) label.textContent = 'Copy';
      }, COPIED_RESET_MS);
    })
    .catch(() => undefined);
}

/** Marks tables wider than their block so the "swipe sideways" hint shows. */
function markWideTables(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('.tableWrapper').forEach((wrapper) => {
    const table = wrapper.querySelector('table');
    const wide = table ? table.scrollWidth > table.clientWidth + 1 : false;
    if (wide) wrapper.dataset.overflow = '';
    else delete wrapper.dataset.overflow;
  });
}

export function RichTextView({
  value,
  headingIds = [],
}: {
  value: unknown;
  headingIds?: string[];
}) {
  const editor = useEditor({
    extensions: RICH_TEXT_EXTENSIONS,
    content: getDocument(value),
    editable: false,
    editorProps: { attributes: { 'aria-label': 'Lesson text' } },
  });

  // The editor's live accordion preview passes a new document on every keystroke.
  useEffect(() => {
    const next = getDocument(value);
    if (JSON.stringify(editor.getJSON()) !== JSON.stringify(next)) {
      editor.commands.setContent(next, { emitUpdate: false });
    }
  }, [editor, value]);

  useEffect(() => {
    const root = editor.view.dom;
    root.querySelectorAll('h1, h2, h3').forEach((heading, index) => {
      const id = headingIds.at(index);
      if (id) heading.id = id;
    });
    root.querySelectorAll<HTMLLIElement>('ul[data-type="taskList"] > li').forEach((item) => {
      const taskText = item.querySelector('div > p')?.textContent;
      if (!taskText?.replace(/[\s\u200B\uFEFF]/g, '')) item.hidden = true;
    });
    // Checklists are display-only; keep students from tabbing to boxes that cannot change.
    root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((box) => {
      box.disabled = true;
    });
    addCopyButtons(root);
    markWideTables(root);
    const onClick = (event: MouseEvent) => {
      const button = event.target instanceof Element ? event.target.closest('.lx-copy') : null;
      if (button instanceof HTMLElement) copyCode(button);
    };
    root.addEventListener('click', onClick);
    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => {
            markWideTables(root);
          })
        : null;
    observer?.observe(root);
    return () => {
      root.removeEventListener('click', onClick);
      observer?.disconnect();
    };
  }, [editor, headingIds, value]);

  return (
    <article className={`w-full min-w-0 max-w-full ${RICH_TEXT_CONTENT_CLASS}`}>
      <EditorContent editor={editor} />
    </article>
  );
}
