import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import type { JSONContent } from '@tiptap/react';
import { RichTextEditor } from './RichTextEditor';
import { TOOLBAR_ITEMS } from './toolbar-config';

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
  for (const item of TOOLBAR_ITEMS.filter(({ label }) =>
    ['Bold', 'Italic', 'Underline', 'Bullet list', 'Checklist', 'Link', 'Undo', 'Redo'].includes(
      label,
    ),
  )) {
    expect(within(toolbar).getByRole('button', { name: item.label })).toBeInTheDocument();
  }
  await user.click(within(toolbar).getByRole('button', { name: 'Paragraph style' }));
  for (const label of ['Paragraph', 'Heading 1', 'Heading 2', 'Heading 3']) {
    expect(await screen.findByRole('button', { name: label })).toBeInTheDocument();
  }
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

it('keeps the More options panel within the editor card width', async () => {
  const user = userEvent.setup();
  render(<RichTextEditor initialValue={doc} editable onChange={vi.fn()} />);
  const toolbar = screen.getByRole('toolbar', { name: 'Text formatting' });
  const editorCard = toolbar.parentElement;
  if (!editorCard) throw new Error('Expected the editor toolbar to be inside its card');
  vi.spyOn(editorCard, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 0, 500, 300));
  vi.spyOn(
    within(toolbar).getByRole('button', { name: 'More options' }),
    'getBoundingClientRect',
  ).mockReturnValue(new DOMRect(520, 0, 40, 30));

  await user.click(within(toolbar).getByRole('button', { name: 'More options' }));

  const panel = await screen.findByRole('region', { name: 'More text options' });
  expect(panel.parentElement).toHaveStyle({ width: '460px' });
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
  await user.click(await screen.findByRole('option', { name: /Warning callout/ }));

  const lastChange = onChange.mock.lastCall?.[0];
  expect(
    lastChange?.content?.some(
      (node) => node.type === 'callout' && node.attrs?.variant === 'warning',
    ),
  ).toBe(true);
  expect(screen.queryByRole('combobox', { name: 'Text color' })).not.toBeInTheDocument();
});

it('shows table controls contextually and inserts rows in the supported table shape', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn<(value: JSONContent) => void>();
  render(<RichTextEditor initialValue={doc} editable onChange={onChange} />);
  expect(screen.queryByRole('group', { name: 'Table controls' })).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Insert table' }));
  await user.click(await screen.findByRole('button', { name: 'Add table row' }));

  expect(screen.getByRole('group', { name: 'Table controls' })).toBeInTheDocument();
  const table = onChange.mock.lastCall?.[0].content?.find((node) => node.type === 'table');
  expect(table?.content).toHaveLength(3);
  expect(table?.content?.[0].content?.[0].type).toBe('tableHeader');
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
  expect(screen.getByRole('option', { name: /Heading 1/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(editor).not.toHaveAttribute('aria-expanded');
  await user.keyboard('{ArrowDown}');
  expect(screen.getByRole('option', { name: /Heading 2/ })).toHaveAttribute(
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

it('can remove a callout again', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn<(value: JSONContent) => void>();
  render(<RichTextEditor initialValue={doc} editable onChange={onChange} />);
  screen.getByRole('textbox', { name: 'Lesson text' }).focus();
  await user.click(screen.getByRole('button', { name: 'Callout' }));
  await user.click(await screen.findByRole('button', { name: 'Tip' }));
  expect(onChange.mock.lastCall?.[0].content?.[0].type).toBe('callout');
  await user.click(screen.getByRole('button', { name: 'Callout' }));
  await user.click(await screen.findByRole('button', { name: 'Remove callout' }));
  expect(onChange.mock.lastCall?.[0].content?.[0].type).toBe('paragraph');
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
  expect(within(toolbar).getByRole('button', { name: 'Paragraph style' })).toBeInTheDocument();
  expect(within(toolbar).getByRole('button', { name: 'More options' })).toBeInTheDocument();
  expect(within(toolbar).queryByRole('combobox')).not.toBeInTheDocument();

  await user.click(within(toolbar).getByRole('button', { name: 'More options' }));
  const moreOptions = await screen.findByRole('region', { name: 'More text options' });
  expect(within(moreOptions).getByRole('button', { name: 'Strikethrough' })).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'Text alignment' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Numbered list' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Insert callout' })).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: 'Insert table' })).toHaveLength(2);
  expect(moreOptions.parentElement).toHaveClass('bg-brand-side');
});

it('opens color and highlight swatches instead of native dropdowns', async () => {
  const user = userEvent.setup();
  render(<RichTextEditor initialValue={doc} editable onChange={vi.fn()} />);
  await user.click(screen.getByRole('button', { name: 'Text color' }));
  expect(await screen.findByRole('group', { name: 'Text color options' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Blue' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Highlight' }));
  expect(await screen.findByRole('group', { name: 'Highlight options' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Pink' })).toBeInTheDocument();
});

it('disables row and column removal when they are not possible', async () => {
  const user = userEvent.setup();
  render(<RichTextEditor initialValue={doc} editable onChange={vi.fn()} />);
  await user.click(screen.getByRole('button', { name: 'Insert table' }));
  const group = await screen.findByRole('group', { name: 'Table controls' });
  expect(within(group).getByRole('button', { name: 'Remove table row' })).toBeEnabled();
  await user.click(within(group).getByRole('button', { name: 'Delete table' }));
  expect(screen.queryByRole('group', { name: 'Table controls' })).not.toBeInTheDocument();
});
