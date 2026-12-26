import { useState } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import type { LessonContent } from '../model/types';
import { lessonKeys } from '../queries';
import { LessonEditorPage } from './LessonEditorPage';

const { fetchLesson, fetchLessonContent } = vi.hoisted(() => ({
  fetchLesson: vi.fn(),
  fetchLessonContent: vi.fn(),
}));
vi.mock('../api/api', () => ({ fetchLesson, fetchLessonContent }));
vi.mock('@/features/admin/courses/queries', () => ({
  courseKeys: { all: ['courses'] },
  useCourseOutline: () => ({ data: undefined }),
}));
// Like the real editor, the stub reads the content only when it mounts.
vi.mock('../components/LessonEditor', () => ({
  LessonEditor: ({ content, onReload }: { content: LessonContent; onReload: () => void }) => {
    const [version] = useState(content.version);
    return (
      <>
        <p>Opened version {version}</p>
        <input aria-label="Draft" />
        <button type="button" onClick={onReload}>
          Reload
        </button>
      </>
    );
  },
}));

const lesson = { id: 'lesson-1', courseId: 'course-1', title: 'Sensors' };
const content = (version: number): LessonContent => ({ version, blocks: [], assets: {} });

beforeEach(() => {
  fetchLesson.mockReset().mockResolvedValue(lesson);
  fetchLessonContent.mockReset().mockResolvedValue(content(1));
});

function renderPage(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  const router = createMemoryRouter([{ path: '/lessons/:id', element: <LessonEditorPage /> }], {
    initialEntries: ['/lessons/lesson-1'],
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return client;
}

async function refetchAll(client: QueryClient) {
  await act(async () => {
    await client.invalidateQueries({ queryKey: lessonKeys.all });
    // Query results reach the page on a later tick.
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

async function typeDraft() {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Draft'), 'unsaved work');
  return user;
}

it('keeps the editor and its edits when a later refetch fails', async () => {
  const client = renderPage();
  await typeDraft();

  fetchLesson.mockRejectedValue(new Error('down'));
  fetchLessonContent.mockRejectedValue(new Error('down'));
  await refetchAll(client);

  expect(screen.getByLabelText('Draft')).toHaveValue('unsaved work');
});

it('keeps the editor and its edits when a reload fails', async () => {
  renderPage();
  const user = await typeDraft();

  fetchLessonContent.mockRejectedValue(new Error('down'));
  await user.click(screen.getByRole('button', { name: 'Reload' }));

  expect(screen.getByLabelText('Draft')).toHaveValue('unsaved work');
});

it('waits for fresh data instead of opening a cached copy', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });
  client.setQueryData(lessonKeys.detail('lesson-1'), lesson);
  client.setQueryData(lessonKeys.content('lesson-1'), content(1));
  fetchLessonContent.mockResolvedValue(content(2));

  renderPage(client);

  expect(await screen.findByText('Opened version 2')).toBeInTheDocument();
});

it('does not remount the editor on a later refetch', async () => {
  const client = renderPage();
  await typeDraft();

  fetchLessonContent.mockResolvedValue(content(2));
  await refetchAll(client);

  expect(screen.getByText('Opened version 1')).toBeInTheDocument();
  expect(screen.getByLabelText('Draft')).toHaveValue('unsaved work');
});
