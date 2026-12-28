import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { API_ERROR_CODE } from '@/lib/api-errors';
import type { LessonLocation } from '../model/lesson-location';
import type {
  Lesson,
  LessonContent,
  LessonContentBlock,
  SaveLessonContentPayload,
} from '../model/types';
import { LessonEditor } from './LessonEditor';

const { saveContent, updateLesson, updateStatus, handout, imageAsset } = vi.hoisted(() => ({
  saveContent:
    vi.fn<(input: { id: string; body: SaveLessonContentPayload }) => Promise<LessonContent>>(),
  updateStatus: vi.fn(),
  updateLesson:
    vi.fn<
      (input: { id: string; body: { title?: string; audience?: string } }) => Promise<Lesson>
    >(),
  handout: {
    id: 'asset-1',
    type: 'PDF',
    title: 'Handout',
    status: 'ACTIVE',
    createdAt: '',
    updatedAt: '',
    file: {
      id: 'file-1',
      status: 'READY',
      lastError: null,
      mimeType: 'application/pdf',
      sizeBytes: 2048,
      originalFilename: 'handout.pdf',
    },
  },
  imageAsset: {
    id: 'image-1',
    type: 'IMAGE',
    title: 'Ultrasonic diagram',
    status: 'ACTIVE',
    createdAt: '',
    updatedAt: '',
    file: {
      id: 'image-file-1',
      status: 'READY',
      lastError: null,
      mimeType: 'image/png',
      sizeBytes: 2048,
      originalFilename: 'diagram.png',
    },
  },
}));
vi.mock('../queries', () => ({
  useSaveLessonContent: () => ({ mutateAsync: saveContent, isPending: false }),
  useUpdateLesson: () => ({ mutateAsync: updateLesson, isPending: false }),
  useUpdateLessonStatus: () => ({ mutateAsync: updateStatus, isPending: false }),
}));
vi.mock('@/features/admin/assets/queries', () => ({
  useAssets: () => ({
    data: { items: [handout, imageAsset], page: 1, limit: 24, total: 2 },
    isPending: false,
    error: null,
  }),
  useAsset: () => ({ data: undefined }),
  useAssetAccess: () => ({
    data: {
      url: 'https://example.test/asset',
      expiresAt: '',
      type: 'IMAGE',
      mimeType: 'image/png',
    },
    isPending: false,
    isError: false,
    isFetching: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

const lesson: Lesson = {
  id: 'lesson-1',
  moduleId: 'module-1',
  courseId: 'course-1',
  title: 'Ultrasonic sensors',
  position: 1,
  status: 'DRAFT',
  audience: 'STUDENT',
  createdAt: '',
  updatedAt: '',
};

const videoBlock: LessonContentBlock = { id: 'v', type: 'VIDEO', content: {} };

const textBlock = (id: string): LessonContentBlock => ({
  id,
  type: 'RICH_TEXT',
  content: { format: 'tiptap', doc: { type: 'doc', content: [{ type: 'paragraph' }] } },
});

const outlineLesson = { ...lesson, releaseCount: 2, blockCount: 1 };
const location: LessonLocation = {
  courseTitle: 'Robotics',
  module: {
    id: 'module-1',
    title: 'Sensors',
    position: 4,
    status: 'ACTIVE',
    lessons: [outlineLesson],
  },
  moduleNumber: 2,
  lessonNumber: 1,
  lesson: outlineLesson,
  next: { ...outlineLesson, id: 'lesson-2', title: 'Light sensors' },
};

function renderEditor(
  blocks: LessonContentBlock[] = [],
  onReload = vi.fn(),
  props: { lesson?: Lesson; location?: LessonLocation } = {},
) {
  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <LessonEditor
          lesson={lesson}
          content={{ version: 3, blocks, assets: {} }}
          onReload={onReload}
          {...props}
        />
      ),
    },
    { path: '/curriculum', element: <p>Curriculum</p> },
  ]);
  render(<RouterProvider router={router} />);
  return { onReload, router };
}

const savedBlocks = () => saveContent.mock.calls[0][0].body.blocks;

async function addBlock(user: ReturnType<typeof userEvent.setup>, label: string) {
  const menuButton = screen.queryByRole('button', { name: 'Add a block' });
  if (menuButton) {
    await user.click(menuButton);
    await user.click(await screen.findByRole('menuitem', { name: label }));
  } else {
    await user.click(screen.getByRole('button', { name: `Add ${label} block` }));
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  saveContent.mockImplementation(({ body }) =>
    Promise.resolve({ version: 4, blocks: body.blocks, assets: {} }),
  );
});

it('disables save until something changes', async () => {
  const user = userEvent.setup();
  renderEditor();
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  expect(screen.getByText('Nothing to save yet')).toBeInTheDocument();
  await addBlock(user, 'Rich text');
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();
});

it('previews the unsaved draft and keeps it when switching back to edit', async () => {
  const user = userEvent.setup();
  renderEditor();
  const title = screen.getByRole('textbox', { name: 'Lesson title' });
  await user.clear(title);
  await user.type(title, 'Draft lesson title');
  await addBlock(user, 'Image');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await user.click(screen.getByRole('radio', { name: 'Preview' }));

  expect(screen.getByRole('heading', { name: 'Draft lesson title' })).toBeInTheDocument();
  expect(screen.getByText('No file chosen.')).toBeInTheDocument();
  expect(screen.queryByText(/need attention before this lesson can be saved/)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Add Rich text block' })).not.toBeInTheDocument();
  expect(updateLesson).not.toHaveBeenCalled();
  expect(saveContent).not.toHaveBeenCalled();

  await user.click(screen.getByRole('radio', { name: 'Edit' }));
  expect(screen.getByRole('textbox', { name: 'Lesson title' })).toHaveValue('Draft lesson title');
  expect(screen.getByRole('button', { name: 'Add Rich text block' })).toBeInTheDocument();
});

it('confirms discarding changes and restores the saved draft', async () => {
  const user = userEvent.setup();
  renderEditor();
  const title = screen.getByRole('textbox', { name: 'Lesson title' });
  await user.clear(title);
  await user.type(title, 'Temporary title');
  await addBlock(user, 'Rich text');

  await user.click(screen.getByRole('button', { name: 'Discard changes' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('Discard unsaved changes?');
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByRole('textbox', { name: 'Lesson title' })).toHaveValue('Temporary title');
  expect(screen.getByRole('button', { name: 'Remove Rich text block' })).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Discard changes' }));
  await user.click(screen.getByRole('button', { name: 'Discard edits' }));
  expect(screen.getByRole('textbox', { name: 'Lesson title' })).toHaveValue('Ultrasonic sensors');
  expect(screen.getByText('This lesson is empty')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  expect(updateLesson).not.toHaveBeenCalled();
  expect(saveContent).not.toHaveBeenCalled();
});

it('blocks saving an empty title without calling the API', async () => {
  const user = userEvent.setup();
  renderEditor([textBlock('a')]);
  await user.clear(screen.getByRole('textbox', { name: 'Lesson title' }));
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(screen.getByText('Add a title for this lesson.')).toBeInTheDocument();
  expect(updateLesson).not.toHaveBeenCalled();
  expect(saveContent).not.toHaveBeenCalled();
});

it('adds a rich-text block and saves with the current version', async () => {
  const user = userEvent.setup();
  renderEditor();
  await addBlock(user, 'Rich text');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(saveContent.mock.calls[0][0].body).toMatchObject({
    expectedVersion: 3,
    blocks: [{ type: 'RICH_TEXT' }],
  });
  expect(await screen.findByText(/All changes saved/)).toBeInTheDocument();
});

it('saves a trimmed title through the lesson endpoint', async () => {
  const user = userEvent.setup();
  renderEditor([textBlock('a')]);
  await user.type(screen.getByRole('textbox', { name: 'Lesson title' }), ' v2  ');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(updateLesson).toHaveBeenCalledWith({
    id: 'lesson-1',
    body: { title: 'Ultrasonic sensors v2' },
  });
  expect(saveContent).not.toHaveBeenCalled();
});

it('removes and reorders blocks', async () => {
  const user = userEvent.setup();
  renderEditor([textBlock('a'), textBlock('b')]);
  await user.click(screen.getAllByRole('button', { name: 'Move Rich text block up' })[1]);
  await user.click(screen.getAllByRole('button', { name: 'Remove Rich text block' })[1]);
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(savedBlocks().map((b) => b.id)).toEqual(['b']);
});

it('duplicates a block with a new id and saves the copy', async () => {
  const user = userEvent.setup();
  renderEditor([textBlock('original')]);
  await user.click(screen.getByRole('button', { name: 'Duplicate Rich text block' }));
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  const ids = savedBlocks().map((block) => block.id);
  expect(ids).toHaveLength(2);
  expect(ids[0]).toBe('original');
  expect(ids[1]).not.toBe('original');
});

it('scrolls to a block from the outline without changing the URL', async () => {
  const user = userEvent.setup();
  const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView');
  const { router } = renderEditor([textBlock('a'), textBlock('b')]);
  const outline = screen.getByRole('navigation', { name: 'Block outline' });
  const outlineLinks = within(outline).getAllByRole('link');
  expect(outlineLinks[0]).toHaveAttribute('aria-current', 'location');
  await user.click(outlineLinks[1]);
  expect(scrollIntoView).toHaveBeenCalled();
  expect(outlineLinks[1]).toHaveAttribute('aria-current', 'location');
  expect(outlineLinks[0]).not.toHaveAttribute('aria-current');
  expect(router.state.location.hash).toBe('');
});

it('undoes a removed block before saving', async () => {
  const user = userEvent.setup();
  renderEditor([textBlock('a'), textBlock('b')]);
  await user.click(screen.getAllByRole('button', { name: 'Remove Rich text block' })[0]);
  await user.click(screen.getByRole('button', { name: 'Undo remove' }));
  expect(screen.getAllByRole('button', { name: 'Remove Rich text block' })).toHaveLength(2);
  expect(screen.getByRole('button', { name: 'Saved' })).toBeDisabled();
  expect(saveContent).not.toHaveBeenCalled();
});

it('saves persisted display settings and renders them in the student preview', async () => {
  const user = userEvent.setup();
  renderEditor();
  await addBlock(user, 'Image');
  await user.click(screen.getByRole('button', { name: 'Choose from Asset Library' }));
  await user.click(await screen.findByRole('button', { name: /Ultrasonic diagram/ }));
  await user.click(screen.getByRole('button', { name: 'Use Image' }));
  await user.type(screen.getByRole('textbox', { name: 'Alt text' }), 'Ultrasonic diagram');
  await user.click(
    within(screen.getByRole('radiogroup', { name: 'Size' })).getByRole('radio', {
      name: 'Small',
    }),
  );

  await addBlock(user, 'Two columns');
  expect(screen.getAllByText('One block per column')).toHaveLength(2);
  expect(screen.getByRole('button', { name: 'Add block to column 1' })).toHaveClass('le-sl');
  await user.click(
    within(screen.getByRole('radiogroup', { name: 'Space' })).getByRole('radio', { name: 'Large' }),
  );
  await user.click(
    within(screen.getByRole('radiogroup', { name: 'Split' })).getByRole('radio', {
      name: '33 / 67',
    }),
  );

  await addBlock(user, 'Accordion');
  await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Self-check hint');
  await user.click(
    within(screen.getByRole('radiogroup', { name: 'Style' })).getByRole('radio', {
      name: 'Hint / Reveal answer',
    }),
  );
  await user.click(screen.getByRole('button', { name: 'Save changes' }));

  expect(savedBlocks()).toMatchObject([
    { type: 'IMAGE', assetId: 'image-1', content: { size: 'small' } },
    { type: 'TWO_COLUMN', content: { gap: 'large', split: '33-67' } },
    { type: 'ACCORDION', content: { title: 'Self-check hint', variant: 'hint' } },
  ]);
  await user.click(screen.getByRole('radio', { name: 'Preview' }));
  const enlarge = screen.getByRole('button', { name: 'Enlarge image: Ultrasonic diagram' });
  expect(enlarge.style.getPropertyValue('--sz')).toBe('35%');
  const columns = screen.getByRole('region', { name: 'Column 1' }).parentElement;
  expect(columns).toHaveAttribute('data-gap', 'large');
  expect(columns?.style.getPropertyValue('--lx-split')).toBe('minmax(0,1fr) minmax(0,2fr)');
  const hint = screen.getByRole('button', { name: 'Self-check hint' });
  expect(hint).toHaveAttribute('aria-expanded', 'false');
  expect(hint.closest('[data-variant]')).toHaveAttribute('data-variant', 'hint');
}, 10_000);

it('reorders blocks by dragging and saves the new order', async () => {
  const user = userEvent.setup();
  renderEditor([textBlock('a'), textBlock('b'), textBlock('c')]);
  const handles = screen.getAllByRole('button', { name: 'Drag Rich text block to reorder' });
  fireEvent.dragStart(handles[0], {
    dataTransfer: {
      effectAllowed: 'none' as DataTransfer['effectAllowed'],
      setData: vi.fn(),
    },
  });
  fireEvent.dragOver(handles[2]);
  fireEvent.drop(handles[2]);
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(savedBlocks().map((block) => block.id)).toEqual(['b', 'c', 'a']);
});

it('offers a reload on version conflict', async () => {
  const user = userEvent.setup();
  saveContent.mockRejectedValue(
    new ApiError(409, 'Conflict', { code: API_ERROR_CODE.VERSION_CONFLICT }),
  );
  const { onReload } = renderEditor();
  await addBlock(user, 'Rich text');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(
    await screen.findByText('This lesson changed while you were editing.'),
  ).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Reload latest version' }));
  expect(onReload).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Discard and reload' }));
  expect(onReload).toHaveBeenCalledOnce();
});

it('does not offer a reload for other 409 errors', async () => {
  const user = userEvent.setup();
  saveContent.mockRejectedValue(new ApiError(409, 'Conflict', { code: API_ERROR_CODE.CONFLICT }));
  renderEditor();
  await addBlock(user, 'Rich text');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(
    await screen.findByText(
      'This conflicts with something that already exists. Refresh and try again.',
    ),
  ).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Reload latest version' })).not.toBeInTheDocument();
});

it('inserts the chosen block type between two blocks', async () => {
  const user = userEvent.setup();
  renderEditor([textBlock('a'), textBlock('b')]);
  await user.click(screen.getByRole('button', { name: 'Insert block before block 2' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Rich text' }));
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  const ids = savedBlocks().map((b) => b.id);
  expect(ids).toHaveLength(3);
  expect([ids[0], ids[2]]).toEqual(['a', 'b']);
});

it('offers every block type in the divider menu', async () => {
  const user = userEvent.setup();
  renderEditor([textBlock('a'), textBlock('b')]);
  await user.click(screen.getByRole('button', { name: 'Insert block before block 2' }));
  for (const name of ['Rich text', 'Accordion', 'Two columns', 'Image', 'Video', 'PDF']) {
    expect(await screen.findByRole('menuitem', { name })).toBeInTheDocument();
  }
});

it('offers one-click block tiles at the end of the lesson', async () => {
  const user = userEvent.setup();
  renderEditor([textBlock('a')]);
  for (const name of ['Rich text', 'Accordion', 'Two columns', 'Image', 'Video', 'PDF']) {
    expect(screen.getByRole('button', { name: `Add ${name} block` })).toBeInTheDocument();
  }
  await user.click(screen.getByRole('button', { name: 'Add Accordion block' }));
  expect(screen.getByRole('textbox', { name: 'Title' })).toBeInTheDocument();
});

it('requires an accordion title and saves its content shape', async () => {
  const user = userEvent.setup();
  renderEditor();
  await addBlock(user, 'Accordion');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(screen.getByText('Add a title so students know what’s inside.')).toBeInTheDocument();
  expect(
    screen.getByText('1 block needs attention before this lesson can be saved.'),
  ).toBeInTheDocument();
  expect(saveContent).not.toHaveBeenCalled();

  await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Common wiring mistakes');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(savedBlocks()).toMatchObject([
    {
      type: 'ACCORDION',
      content: {
        title: 'Common wiring mistakes',
        body: { format: 'tiptap', doc: { type: 'doc' } },
      },
    },
  ]);
});

it('adds and saves a block inside a column without allowing nested layouts', async () => {
  const user = userEvent.setup();
  renderEditor();
  await addBlock(user, 'Two columns');
  await user.click(screen.getByRole('button', { name: 'Add block to column 1' }));
  expect(await screen.findByRole('menuitem', { name: 'Rich text' })).toBeInTheDocument();
  expect(screen.getByRole('menuitem', { name: /Two columns/ })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await user.click(screen.getByRole('menuitem', { name: 'Rich text' }));
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(savedBlocks()).toMatchObject([
    {
      type: 'TWO_COLUMN',
      columns: [{ type: 'RICH_TEXT' }, null],
    },
  ]);
});

it('blocks saving a column child that needs an asset', async () => {
  const user = userEvent.setup();
  renderEditor();
  await addBlock(user, 'Two columns');
  await user.click(screen.getByRole('button', { name: 'Add block to column 1' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Image' }));
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(screen.getByText('Choose an image to save this block.')).toBeInTheDocument();
  expect(saveContent).not.toHaveBeenCalled();
});

it('updates a nested accordion and preserves its body when saving', async () => {
  const user = userEvent.setup();
  const accordion: LessonContentBlock = {
    id: 'nested-accordion',
    type: 'ACCORDION',
    content: {
      title: 'Old title',
      body: {
        format: 'tiptap',
        doc: { type: 'doc', content: [{ type: 'paragraph' }] },
      },
    },
  };
  const layout: LessonContentBlock = {
    id: 'layout',
    type: 'TWO_COLUMN',
    content: {},
    columns: [accordion, null],
  };
  renderEditor([layout]);
  const title = screen.getByRole('textbox', { name: 'Title (Column 1)' });
  await user.clear(title);
  await user.type(title, 'Updated title');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(savedBlocks()).toMatchObject([
    {
      columns: [
        {
          type: 'ACCORDION',
          content: {
            title: 'Updated title',
            body: { format: 'tiptap', doc: { type: 'doc' } },
          },
        },
        null,
      ],
    },
  ]);
});

it('removes a nested block and leaves its column empty', async () => {
  const user = userEvent.setup();
  const layout: LessonContentBlock = {
    id: 'layout',
    type: 'TWO_COLUMN',
    content: {},
    columns: [textBlock('nested'), null],
  };
  renderEditor([layout]);
  await user.click(screen.getByRole('button', { name: 'Remove Rich text block from column 1' }));
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(savedBlocks()).toMatchObject([{ type: 'TWO_COLUMN', columns: [null, null] }]);
});

it('clears the undo action when a removed column slot is filled', async () => {
  const user = userEvent.setup();
  const layout: LessonContentBlock = {
    id: 'layout',
    type: 'TWO_COLUMN',
    content: {},
    columns: [textBlock('nested'), null],
  };
  renderEditor([layout]);
  await user.click(screen.getByRole('button', { name: 'Remove Rich text block from column 1' }));
  expect(screen.getByRole('button', { name: 'Undo remove' })).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Add block to column 1' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Rich text' }));

  expect(screen.queryByRole('button', { name: 'Undo remove' })).not.toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Remove Rich text block from column 1' }),
  ).toBeInTheDocument();
});

it('blocks saving an image block that has no file', async () => {
  const user = userEvent.setup();
  renderEditor();
  await addBlock(user, 'Image');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(screen.getByText('Choose an image to save this block.')).toBeInTheDocument();
  await user.click(screen.getByRole('link', { name: 'Block 1 · Image needs a file' }));
  expect(screen.getByRole('button', { name: 'Choose from Asset Library' })).toBeInTheDocument();
  expect(saveContent).not.toHaveBeenCalled();
});

it('moves the focus to Replace after a file is picked', async () => {
  const user = userEvent.setup();
  renderEditor([{ id: 'pdf', type: 'PDF', content: {} }]);
  await user.click(screen.getByRole('button', { name: 'Choose from Asset Library' }));
  await user.click(await screen.findByRole('button', { name: /Handout/ }));
  await user.click(screen.getByRole('button', { name: 'Use PDF' }));
  expect(await screen.findByRole('button', { name: 'Replace PDF' })).toHaveFocus();
});

it('saves a picked asset with its caption and display on a PDF block', async () => {
  const user = userEvent.setup();
  renderEditor();
  await addBlock(user, 'PDF');
  await user.click(screen.getByRole('button', { name: 'Choose from Asset Library' }));
  await user.click(screen.getByRole('button', { name: /Handout/ }));
  await user.click(screen.getByRole('button', { name: 'Use PDF' }));
  await user.type(screen.getByRole('textbox', { name: 'Caption (optional)' }), 'Read first');
  const showAs = screen.getByRole('radiogroup', { name: 'Show as' });
  expect(within(showAs).getByRole('radio', { name: 'Compact card' })).toBeChecked();
  await user.click(within(showAs).getByRole('radio', { name: 'Scrolling viewer' }));
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(savedBlocks()).toMatchObject([
    { type: 'PDF', assetId: 'asset-1', content: { caption: 'Read first', display: 'viewer' } },
  ]);
});

it('asks before leaving with unsaved changes', async () => {
  const user = userEvent.setup();
  const { router } = renderEditor();
  await addBlock(user, 'Rich text');
  await act(() => router.navigate('/curriculum'));
  expect(
    await screen.findByRole('dialog', { name: 'Discard unsaved changes?' }),
  ).toBeInTheDocument();
  expect(router.state.location.pathname).toBe('/');
  await user.click(screen.getByRole('button', { name: 'Keep editing' }));
  expect(router.state.location.pathname).toBe('/');
  await act(() => router.navigate('/curriculum'));
  const dialog = await screen.findByRole('dialog', { name: 'Discard unsaved changes?' });
  await user.click(within(dialog).getByRole('button', { name: 'Discard changes' }));
  expect(router.state.location.pathname).toBe('/curriculum');
});

it('saves and then leaves from the unsaved changes dialog', async () => {
  const user = userEvent.setup();
  const { router } = renderEditor();
  await addBlock(user, 'Rich text');
  await act(() => router.navigate('/curriculum'));
  await user.click(await screen.findByRole('button', { name: 'Save and leave' }));
  expect(await screen.findByText('Curriculum')).toBeInTheDocument();
  expect(saveContent).toHaveBeenCalledOnce();
});

it('stays on the page and shows the error when saving before leaving fails', async () => {
  const user = userEvent.setup();
  saveContent.mockRejectedValue(new ApiError(409, 'x', { code: API_ERROR_CODE.VERSION_CONFLICT }));
  const { router } = renderEditor();
  await addBlock(user, 'Rich text');
  await act(() => router.navigate('/curriculum'));
  await user.click(await screen.findByRole('button', { name: 'Save and leave' }));
  expect(await screen.findByText(/Copy your changes before you reload/)).toBeInTheDocument();
  expect(router.state.location.pathname).toBe('/');
  await waitFor(() => {
    expect(screen.queryByRole('button', { name: 'Save and leave' })).not.toBeInTheDocument();
  });
});

it('publishes only when everything is saved', async () => {
  const user = userEvent.setup();
  updateStatus.mockResolvedValue({});
  renderEditor([textBlock('a')], vi.fn(), { location });
  const title = screen.getByRole('textbox', { name: 'Lesson title' });
  await user.type(title, '!');
  expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
  await user.type(title, '{Backspace}');
  await user.click(screen.getByRole('button', { name: 'Publish' }));
  await user.click(await screen.findByRole('button', { name: 'Publish lesson' }));
  expect(updateStatus).toHaveBeenCalledWith({ id: 'lesson-1', status: 'ACTIVE' });
});

it('explains that the module must be published first', () => {
  renderEditor([textBlock('a')], vi.fn(), {
    location: { ...location, module: { ...location.module, status: 'DRAFT' } },
  });
  expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
  expect(screen.getByText('Publish its module first.')).toBeInTheDocument();
});

it('confirms before hiding a released lesson from students', async () => {
  const user = userEvent.setup();
  updateLesson.mockResolvedValue(lesson);
  renderEditor([textBlock('a')], vi.fn(), { location });
  await user.click(screen.getByRole('button', { name: 'Change to teachers only' }));
  expect(updateLesson).not.toHaveBeenCalled();
  await user.click(await screen.findByRole('button', { name: 'Make teachers only' }));
  expect(updateLesson).toHaveBeenCalledWith({
    id: 'lesson-1',
    body: { audience: 'TEACHER_ONLY' },
  });
});

it('links to the next lesson and warns on an archived one', () => {
  renderEditor([], vi.fn(), { location, lesson: { ...lesson, status: 'ARCHIVED' } });
  expect(screen.getByRole('link', { name: /Next lesson/ })).toHaveAttribute(
    'href',
    '/steamx/admin/lessons/lesson-2/edit',
  );
  expect(screen.queryByRole('link', { name: /Previous lesson/ })).not.toBeInTheDocument();
  expect(screen.getByText(/still show your edits/)).toBeInTheDocument();
});

it('warns when the lesson is almost full', () => {
  renderEditor(Array.from({ length: 92 }, (_, index) => ({ ...videoBlock, id: String(index) })));
  expect(screen.getByText(/92 of 100 blocks used/)).toBeInTheDocument();
});

it('leaves without a prompt when nothing changed', async () => {
  const { router } = renderEditor();
  await act(() => router.navigate('/curriculum'));
  expect(router.state.location.pathname).toBe('/curriculum');
});

it('shows a backend title error next to the field', async () => {
  const user = userEvent.setup();
  updateLesson.mockRejectedValue(
    new ApiError(400, 'Invalid', {
      code: API_ERROR_CODE.VALIDATION_ERROR,
      details: [{ field: 'title', errors: ['Title is too long'] }],
    }),
  );
  renderEditor([textBlock('a')]);
  const input = screen.getByRole('textbox', { name: 'Lesson title' });
  expect(input).toHaveAttribute('maxlength', '200');
  await user.type(input, ' x');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(await screen.findByText('Title is too long')).toBeInTheDocument();
  expect(input).toBeInvalid();
  expect(input).toHaveAccessibleDescription('Title is too long');
  expect(saveContent).not.toHaveBeenCalled();
});

it('moves between toolbar buttons with the arrow keys', async () => {
  const user = userEvent.setup();
  renderEditor([textBlock('a')]);
  const textStyle = screen.getByRole('combobox', { name: 'Text style' });
  act(() => {
    textStyle.focus();
  });
  await user.keyboard('{ArrowRight}');
  expect(screen.getByRole('button', { name: 'Bold' })).toHaveFocus();
});

it('names the block the server refused, until that block changes', async () => {
  const user = userEvent.setup();
  const accordion: LessonContentBlock = {
    id: 'a',
    type: 'ACCORDION',
    content: { title: 'More', body: { format: 'tiptap', doc: { type: 'doc', content: [] } } },
  };
  renderEditor([textBlock('t'), accordion]);
  saveContent.mockRejectedValue(
    new ApiError(400, 'Invalid', {
      code: API_ERROR_CODE.INVALID_LESSON_CONTENT,
      details: [{ path: 'blocks[1].content.title', code: 'TOO_LONG', message: 'x' }],
    }),
  );
  const title = screen.getByDisplayValue('More');
  await user.type(title, '!');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));

  expect(
    await screen.findByRole('link', { name: 'Block 2 · Accordion has too much text' }),
  ).toBeInTheDocument();
  await user.type(title, '{Backspace}');
  expect(screen.queryByText(/has too much text/)).not.toBeInTheDocument();
});

it('keeps the keyboard focus when blocks are moved and removed', async () => {
  const user = userEvent.setup();
  renderEditor([textBlock('one'), videoBlock]);

  // At the end of the list "down" is disabled, so the focus goes to "up".
  await user.click(screen.getByRole('button', { name: 'Move Rich text block down' }));
  expect(screen.getByRole('button', { name: 'Move Rich text block up' })).toHaveFocus();

  await user.click(screen.getByRole('button', { name: 'Remove Video block' }));
  expect(screen.getByRole('button', { name: 'Drag Rich text block to reorder' })).toHaveFocus();
  await user.click(screen.getByRole('button', { name: 'Remove Rich text block' }));
  expect(screen.getByRole('button', { name: 'Add Rich text block' })).toHaveFocus();
});

it('keeps the keyboard focus in a column when its block is removed or added', async () => {
  const user = userEvent.setup();
  renderEditor([
    {
      id: 'layout',
      type: 'TWO_COLUMN',
      content: {},
      columns: [{ id: 'c', type: 'VIDEO', content: {} }, null],
    },
  ]);
  const column = screen.getByRole('region', { name: 'Column 1' });
  await user.click(within(column).getByRole('button', { name: /Remove Video block/ }));
  const add = within(column).getByRole('button', { name: 'Add block to column 1' });
  expect(add).toHaveFocus();

  await user.click(add);
  await user.click(await screen.findByRole('menuitem', { name: 'Image' }));
  expect(within(column).getByRole('button', { name: /Choose from Asset Library/ })).toHaveFocus();
});
