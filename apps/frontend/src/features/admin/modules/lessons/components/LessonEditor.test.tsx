import { act, render, screen, within, waitFor } from '@testing-library/react';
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

it('removes and reorders blocks', async () => {
  const user = userEvent.setup();
  renderEditor([textBlock('a'), textBlock('b')]);
  await user.click(screen.getAllByRole('button', { name: 'Move Rich text block up' })[1]);
  await user.click(screen.getAllByRole('button', { name: 'Remove Rich text block' })[1]);
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(savedBlocks().map((b) => b.id)).toEqual(['b']);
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
  // The page shows the error before the leave dialog has closed.
  await waitFor(() => {
    expect(screen.queryByRole('button', { name: 'Save and leave' })).not.toBeInTheDocument();
  });
  expect(router.state.location.pathname).toBe('/');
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
