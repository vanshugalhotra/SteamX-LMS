import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import type { JSONContent } from '@tiptap/react';
import { RichTextEditor } from './RichTextEditor';

const doc: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };

beforeEach(() => {
  Object.defineProperty(document, 'elementFromPoint', {
    configurable: true,
    value: () => document.querySelector('.ProseMirror'),
  });
  Object.defineProperty(Range.prototype, 'getClientRects', {
    configurable: true,
    value: () => [],
  });
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
    configurable: true,
    value: () => new DOMRect(),
  });
});

it('keeps common formatting visible and groups the remaining actions in More options', async () => {
  const user = userEvent.setup();
  render(<RichTextEditor initialValue={doc} editable onChange={vi.fn()} />);
  const toolbar = screen.getByRole('toolbar', { name: 'Text formatting' });
  for (const label of [
    'Bold',
    'Italic',
    'Underline',
    'Text colour',
    'Highlight',
    'Bullet list',
    'Checklist',
    'Link',
    'Callout box',
    'Table',
    'Code block',
    'Undo',
    'Redo',
  ]) {
    expect(within(toolbar).getByRole('button', { name: label })).toBeInTheDocument();
  }
  const style = within(toolbar).getByRole('combobox', { name: 'Text style' });
  expect(
    within(style)
      .getAllByRole('option')
      .map((option) => option.textContent),
  ).toEqual(['Paragraph', 'Heading 1', 'Heading 2', 'Heading 3']);
  await user.keyboard('{Escape}');
  await user.click(within(toolbar).getByRole('button', { name: 'More options' }));
  expect(await screen.findByRole('button', { name: 'Strikethrough' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Superscript' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Numbered list' })).toBeInTheDocument();
});

it('creates checklist items and toggles their checked state when clicked', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn<(value: JSONContent) => void>();
  const { container } = render(<RichTextEditor initialValue={doc} editable onChange={onChange} />);
  screen.getByRole('textbox', { name: 'Lesson text' }).focus();

  await user.click(screen.getByRole('button', { name: 'Checklist' }));
  const checkbox = await screen.findByRole('checkbox');
  const taskItem = container.querySelector('ul[data-type="taskList"] > li');
  expect(checkbox).not.toBeChecked();
  expect(taskItem).toHaveAttribute('data-checked', 'false');
  expect(container.querySelector('.lesson-rich-text ul[data-type="taskList"]')).toBeInTheDocument();
  await user.click(checkbox);

  expect(checkbox).toBeChecked();
  expect(taskItem).toHaveAttribute('data-checked', 'true');
  expect(
    onChange.mock.lastCall?.[0].content?.find((node) => node.type === 'taskList')?.content?.[0]
      ?.attrs?.checked,
  ).toBe(true);
});

it('opens More options as an inline panel inside the toolbar', async () => {
  const user = userEvent.setup();
  render(<RichTextEditor initialValue={doc} editable onChange={vi.fn()} />);
  const toolbar = screen.getByRole('toolbar', { name: 'Text formatting' });
  const more = within(toolbar).getByRole('button', { name: 'More options' });
  expect(more).toHaveAttribute('aria-expanded', 'false');

  await user.click(more);

  expect(more).toHaveAttribute('aria-expanded', 'true');
  expect(within(toolbar).getByRole('group', { name: 'More text options' })).toBeInTheDocument();
  await user.click(more);
  expect(within(toolbar).queryByRole('group', { name: 'More text options' })).toBeNull();
});

it('toggles the pressed state of a formatting button', async () => {
  const user = userEvent.setup();
  render(<RichTextEditor initialValue={doc} editable onChange={vi.fn()} />);
  const bold = screen.getByRole('button', { name: 'Bold' });
  expect(bold).toHaveAttribute('aria-pressed', 'false');
  await user.click(bold);
  expect(bold).toHaveAttribute('aria-pressed', 'true');
});

it('inserts a callout from the slash menu using the canonical variant value', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn<(value: JSONContent) => void>();
  render(<RichTextEditor initialValue={doc} editable onChange={onChange} />);
  const editor = screen.getByRole('textbox', { name: 'Lesson text' });
  editor.focus();
  await user.keyboard('/warning');
  const menu = await screen.findByRole('listbox', { name: 'Quick insert' });
  await user.click(within(menu).getByRole('option', { name: /Warning/ }));

  const lastChange = onChange.mock.lastCall?.[0];
  expect(
    lastChange?.content?.some(
      (node) => node.type === 'callout' && node.attrs?.variant === 'warning',
    ),
  ).toBe(true);
  expect(screen.queryByRole('listbox', { name: 'Quick insert' })).not.toBeInTheDocument();
});

it('shows table controls contextually and inserts rows in the supported table shape', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn<(value: JSONContent) => void>();
  render(<RichTextEditor initialValue={doc} editable onChange={onChange} />);
  expect(screen.queryByRole('group', { name: 'Table controls' })).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Table' }));
  await user.click(await screen.findByRole('button', { name: 'Add table row' }));

  expect(screen.getByRole('group', { name: 'Table controls' })).toBeInTheDocument();
  const table = onChange.mock.lastCall?.[0].content?.find((node) => node.type === 'table');
  expect(table?.content).toHaveLength(3);
  expect(table?.content?.[0].content?.[0].type).toBe('tableHeader');
});

it('keeps the typed text when the slash menu is dismissed with Escape', async () => {
  const user = userEvent.setup();
  render(<RichTextEditor initialValue={doc} editable onChange={vi.fn()} />);
  const editor = screen.getByRole('textbox', { name: 'Lesson text' });
  editor.focus();
  await user.keyboard('/');
  expect(await screen.findByRole('listbox', { name: 'Quick insert' })).toBeInTheDocument();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('listbox', { name: 'Quick insert' })).not.toBeInTheDocument();
  expect(editor.textContent).toBe('/');
});

it('closes the slash menu when the editor loses focus', async () => {
  const user = userEvent.setup();
  render(
    <>
      <RichTextEditor initialValue={doc} editable onChange={vi.fn()} />
      <button type="button">Elsewhere</button>
    </>,
  );
  screen.getByRole('textbox', { name: 'Lesson text' }).focus();
  await user.keyboard('/');
  expect(await screen.findByRole('listbox', { name: 'Quick insert' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
  expect(screen.queryByRole('listbox', { name: 'Quick insert' })).not.toBeInTheDocument();
});

it('moves through slash commands with the arrow keys and runs the active one', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn<(value: JSONContent) => void>();
  render(<RichTextEditor initialValue={doc} editable onChange={onChange} />);
  const editor = screen.getByRole('textbox', { name: 'Lesson text' });
  editor.focus();
  await user.keyboard('/heading');
  const menu = screen.getByRole('listbox', { name: 'Quick insert' });
  expect(within(menu).getByRole('option', { name: /Heading 1/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(editor).not.toHaveAttribute('aria-expanded');
  await user.keyboard('{ArrowDown}');
  expect(within(menu).getByRole('option', { name: /Heading 2/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(editor).toHaveAttribute('aria-activedescendant', expect.stringContaining('-item-1'));
  await user.keyboard('{Enter}');
  const heading = onChange.mock.lastCall?.[0].content?.[0];
  expect(heading).toMatchObject({ type: 'heading', attrs: { level: 2 } });
  expect(editor).not.toHaveAttribute('aria-activedescendant');
});

it('gives every editor on the page unique control ids', () => {
  const { container } = render(
    <>
      <RichTextEditor initialValue={doc} editable onChange={vi.fn()} />
      <RichTextEditor initialValue={doc} editable onChange={vi.fn()} />
    </>,
  );
  const ids = [...container.querySelectorAll('[id]')].map((node) => node.id);
  expect(new Set(ids).size).toBe(ids.length);
});

it('wraps text in a callout from the toolbar and can remove the box again', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn<(value: JSONContent) => void>();
  render(<RichTextEditor initialValue={doc} editable onChange={onChange} />);
  screen.getByRole('textbox', { name: 'Lesson text' }).focus();
  await user.click(screen.getByRole('button', { name: 'Callout box' }));
  await user.click(await screen.findByRole('button', { name: 'Tip' }));
  expect(onChange.mock.lastCall?.[0].content?.[0]).toMatchObject({
    type: 'callout',
    attrs: { variant: 'tip' },
  });
  const controls = await screen.findByRole('toolbar', { name: 'Callout controls' });
  await user.click(within(controls).getByRole('button', { name: 'Remove callout box' }));
  expect(onChange.mock.lastCall?.[0].content?.[0].type).toBe('paragraph');
});

it('adds a block below from the slash menu, but not inside accordions', async () => {
  const user = userEvent.setup();
  const onInsertBlock = vi.fn();
  const { unmount } = render(
    <RichTextEditor initialValue={doc} editable onChange={vi.fn()} onInsertBlock={onInsertBlock} />,
  );
  screen.getByRole('textbox', { name: 'Lesson text' }).focus();
  await user.keyboard('/image');
  const menu = screen.getByRole('listbox', { name: 'Quick insert' });
  expect(within(menu).getByText('Add a block below')).toBeInTheDocument();
  await user.keyboard('{Enter}');
  expect(onInsertBlock).toHaveBeenCalledWith(expect.objectContaining({ type: 'IMAGE' }));
  unmount();

  render(<RichTextEditor initialValue={doc} editable onChange={vi.fn()} placement="accordion" />);
  screen.getByRole('textbox', { name: 'Lesson text' }).focus();
  await user.keyboard('/image');
  const option = within(screen.getByRole('listbox', { name: 'Quick insert' })).getByRole('option', {
    name: /Image/,
  });
  expect(option).toBeDisabled();
  expect(option).toHaveTextContent('Not inside an accordion');
});

it('shows callout controls when its content is clicked and saves variant changes', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn<(value: JSONContent) => void>();
  const calloutDoc: JSONContent = {
    type: 'doc',
    content: [
      {
        type: 'callout',
        attrs: { variant: 'note' },
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Callout text' }] }],
      },
    ],
  };
  render(<RichTextEditor initialValue={calloutDoc} editable onChange={onChange} />);
  await user.click(screen.getByText('Note'));

  const controls = await screen.findByRole('toolbar', { name: 'Callout controls' });
  await user.click(within(controls).getByRole('button', { name: 'Learning objective' }));
  expect(onChange.mock.lastCall?.[0].content?.[0]).toMatchObject({
    type: 'callout',
    attrs: { variant: 'objective' },
  });
  await user.click(within(controls).getByRole('button', { name: 'Remove callout box' }));
  expect(onChange.mock.lastCall?.[0].content?.[0].type).toBe('paragraph');
});

it('shows code-language choices on the selected block and saves the language', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn<(value: JSONContent) => void>();
  const codeDoc: JSONContent = {
    type: 'doc',
    content: [
      {
        type: 'codeBlock',
        attrs: { language: null },
        content: [{ type: 'text', text: 'print("hello")' }],
      },
    ],
  };
  render(<RichTextEditor initialValue={codeDoc} editable onChange={onChange} />);
  await user.click(screen.getByText('print("hello")'));

  const controls = await screen.findByRole('toolbar', { name: 'Code block controls' });
  expect(within(controls).getByRole('button', { name: 'Remove code block' })).toBeInTheDocument();
  await user.click(within(controls).getByRole('button', { name: 'Python' }));
  expect(onChange.mock.lastCall?.[0].content?.[0]).toMatchObject({
    type: 'codeBlock',
    attrs: { language: 'python' },
  });
});

it('keeps the main toolbar compact and exposes formatting through More options', async () => {
  const user = userEvent.setup();
  render(<RichTextEditor initialValue={doc} editable onChange={vi.fn()} />);
  const toolbar = screen.getByRole('toolbar', { name: 'Text formatting' });
  expect(within(toolbar).queryByRole('button', { name: 'Strikethrough' })).toBeNull();

  await user.click(within(toolbar).getByRole('button', { name: 'More options' }));
  const moreOptions = within(toolbar).getByRole('group', { name: 'More text options' });
  expect(within(moreOptions).getByRole('button', { name: 'Strikethrough' })).toBeInTheDocument();
  expect(within(toolbar).getByRole('group', { name: 'Text alignment' })).toBeInTheDocument();
  const insert = within(toolbar).getByRole('group', { name: 'Insert options' });
  for (const label of ['Numbered list', 'Callout box', 'Quote', 'Code block', 'Table', 'Divider']) {
    expect(within(insert).getByRole('button', { name: label })).toBeInTheDocument();
  }
});

it('opens color and highlight swatches instead of native dropdowns', async () => {
  const user = userEvent.setup();
  render(<RichTextEditor initialValue={doc} editable onChange={vi.fn()} />);
  await user.click(screen.getByRole('button', { name: 'Text colour' }));
  expect(await screen.findByRole('group', { name: 'Text colour options' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Blue' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Highlight' }));
  expect(await screen.findByRole('group', { name: 'Highlight options' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Pink' })).toBeInTheDocument();
});

it('disables row and column removal when they are not possible', async () => {
  const user = userEvent.setup();
  render(<RichTextEditor initialValue={doc} editable onChange={vi.fn()} />);
  await user.click(screen.getByRole('button', { name: 'Table' }));
  const group = await screen.findByRole('group', { name: 'Table controls' });
  expect(within(group).getByRole('button', { name: 'Remove table row' })).toBeEnabled();
  await user.click(within(group).getByRole('button', { name: 'Delete table' }));
  expect(screen.queryByRole('group', { name: 'Table controls' })).not.toBeInTheDocument();
});

it('shows table controls only once the editor has the focus', async () => {
  const cell = (text: string): JSONContent => ({
    type: 'tableCell',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  });
  const tableDoc: JSONContent = {
    type: 'doc',
    content: [
      { type: 'table', content: [{ type: 'tableRow', content: [cell('Sensor'), cell('Use')] }] },
    ],
  };
  render(<RichTextEditor initialValue={tableDoc} editable onChange={vi.fn()} />);
  // The position is set in an animation frame.
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  expect(screen.queryByRole('group', { name: 'Table controls' })).not.toBeInTheDocument();

  // Not a click: jsdom has no layout, so a click would put the caret before the table.
  act(() => {
    screen.getByRole('textbox', { name: 'Lesson text' }).focus();
  });
  expect(await screen.findByRole('group', { name: 'Table controls' })).toBeInTheDocument();
});

it('shows on the Link button that the caret is in a link', async () => {
  const linkDoc: JSONContent = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'Guide',
            marks: [{ type: 'link', attrs: { href: 'https://example.org' } }],
          },
        ],
      },
    ],
  };
  render(<RichTextEditor initialValue={linkDoc} editable onChange={vi.fn()} />);
  const link = screen.getByRole('button', { name: 'Link' });
  expect(link).toHaveAttribute('aria-pressed', 'false');

  screen.getByRole('textbox', { name: 'Lesson text' }).focus();
  const text = screen.getByText('Guide').firstChild;
  if (!text) throw new Error('Expected the link text');
  window.getSelection()?.setPosition(text, 2);
  document.dispatchEvent(new Event('selectionchange'));

  await waitFor(() => {
    expect(link).toHaveAttribute('aria-pressed', 'true');
  });
});
