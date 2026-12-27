import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { PATHS } from '@/lib/paths';
import { ApiError } from '@/lib/api-client';
import type { CourseOutline } from '../model/types';

const {
  useCourseOutlineMock,
  updateStatusMutateAsync,
  createModuleMutateAsync,
  updateModuleMutateAsync,
  updateModuleStatusMutateAsync,
  reorderModulesMutate,
  updateLessonMutateAsync,
  createLessonMutateAsync,
  updateLessonStatusMutateAsync,
  reorderLessonsMutate,
  deleteModuleMock,
  deleteLessonMock,
  toastSuccess,
  toastErrorMock,
} = vi.hoisted(() => ({
  deleteModuleMock: vi.fn(),
  deleteLessonMock: vi.fn(),
  useCourseOutlineMock: vi.fn(),
  updateStatusMutateAsync: vi.fn(),
  createModuleMutateAsync: vi.fn(),
  updateModuleMutateAsync: vi.fn(),
  updateModuleStatusMutateAsync: vi.fn(),
  reorderModulesMutate: vi.fn(),
  updateLessonMutateAsync: vi.fn(),
  createLessonMutateAsync: vi.fn(),
  updateLessonStatusMutateAsync: vi.fn(),
  reorderLessonsMutate: vi.fn(),
  toastSuccess: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock('../queries', () => ({
  useCourseOutline: useCourseOutlineMock,
  useUpdateCourseStatus: () => ({ mutateAsync: updateStatusMutateAsync, isPending: false }),
}));
vi.mock('sonner', () => ({ toast: { success: toastSuccess, error: toastErrorMock } }));
vi.mock('@/features/admin/modules/queries', () => ({
  useDeleteCourseModule: () => ({ mutateAsync: deleteModuleMock }),
  useCreateCourseModule: () => ({ mutateAsync: createModuleMutateAsync, isPending: false }),
  useUpdateCourseModule: () => ({ mutateAsync: updateModuleMutateAsync, isPending: false }),
  useUpdateCourseModuleStatus: () => ({
    mutateAsync: updateModuleStatusMutateAsync,
    isPending: false,
  }),
  useReorderCourseModules: () => ({ mutate: reorderModulesMutate, isPending: false }),
}));
vi.mock('@/features/admin/modules/lessons/queries', () => ({
  useDeleteLesson: () => ({ mutateAsync: deleteLessonMock }),
  useCreateLesson: () => ({ mutateAsync: createLessonMutateAsync, isPending: false }),
  useUpdateLesson: () => ({ mutateAsync: updateLessonMutateAsync, isPending: false }),
  useUpdateLessonStatus: () => ({
    mutateAsync: updateLessonStatusMutateAsync,
    isPending: false,
  }),
  useReorderLessons: () => ({ mutate: reorderLessonsMutate, isPending: false }),
}));
vi.mock('@/components/ui/confirm-dialog', async () => {
  const { ConfirmDialogMock } = await import('@/test/mocks/confirm-dialog');
  return { ConfirmDialog: ConfirmDialogMock };
});

vi.mock('../components/CourseArchiveImpact', () => ({ CourseArchiveImpact: () => null }));

import { CourseCurriculumPage } from './CourseCurriculumPage';

const outline: CourseOutline = {
  course: {
    id: 'course-1',
    title: 'Science Grade 6',
    description: 'Plants, matter, forces and energy.',
    status: 'ACTIVE',
  },
  modules: [
    {
      id: 'module-1',
      title: 'Plants & Energy',
      position: 1,
      status: 'ACTIVE',
      lessons: [
        {
          id: 'lesson-1',
          title: 'How plants make food',
          position: 1,
          status: 'ACTIVE',
          audience: 'STUDENT',
          releaseCount: 2,
          blockCount: 5,
        },
        {
          id: 'lesson-2',
          title: 'Teaching notes: lab setup',
          position: 2,
          status: 'DRAFT',
          audience: 'TEACHER_ONLY',
          releaseCount: 0,
          blockCount: 0,
        },
      ],
    },
  ],
};

interface OutlineQueryResult {
  data?: CourseOutline;
  error?: unknown;
  isPending: boolean;
  isError: boolean;
  refetch: ReturnType<typeof vi.fn>;
}

function mockOutline(overrides: Partial<OutlineQueryResult> = {}) {
  const result: OutlineQueryResult = {
    data: outline,
    isPending: false,
    isError: false,
    refetch: vi.fn(),
    ...overrides,
  };
  useCourseOutlineMock.mockReturnValue(result);
  return result;
}

function pageElement(state?: unknown) {
  return (
    <TestRouter initialEntries={[{ pathname: PATHS.admin.courseCurriculum('course-1'), state }]}>
      <Routes>
        <Route path={PATHS.admin.courseCurriculum(':id')} element={<CourseCurriculumPage />} />
        <Route path={PATHS.admin.lessonEdit(':id')} element={<div>Lesson editor route</div>} />
      </Routes>
    </TestRouter>
  );
}

function renderPage(state?: unknown) {
  return render(pageElement(state));
}

describe('CourseCurriculumPage', () => {
  beforeEach(() => {
    useCourseOutlineMock.mockReset();
    deleteModuleMock.mockReset();
    deleteLessonMock.mockReset();
    updateStatusMutateAsync.mockReset();
    createModuleMutateAsync.mockReset();
    updateModuleMutateAsync.mockReset();
    updateModuleStatusMutateAsync.mockReset();
    reorderModulesMutate.mockReset();
    updateLessonMutateAsync.mockReset();
    createLessonMutateAsync.mockReset();
    updateLessonStatusMutateAsync.mockReset();
    reorderLessonsMutate.mockReset();
    toastSuccess.mockReset();
  });

  it('shows course summary, ordered modules, lessons, and audience', () => {
    mockOutline();

    renderPage();

    expect(screen.getByRole('heading', { name: 'Science Grade 6' })).toBeInTheDocument();
    expect(screen.getByText('Modules', { selector: 'dt' }).nextElementSibling).toHaveTextContent(
      '1',
    );
    expect(screen.getByText('Lessons', { selector: 'dt' }).nextElementSibling).toHaveTextContent(
      '2',
    );
    expect(screen.getByText('1 published · 1 draft')).toBeInTheDocument();
    expect(screen.getByText('How plants make food')).toBeInTheDocument();
    expect(screen.queryByText('Students')).not.toBeInTheDocument();
    expect(screen.getByText('Teachers only')).toBeInTheDocument();
  });

  it('shows a note when the course is a draft', () => {
    mockOutline({
      data: {
        ...outline,
        course: { ...outline.course, status: 'DRAFT' },
      },
    });

    renderPage();

    expect(screen.getByRole('note')).toHaveTextContent(
      'Students can’t see its content until it’s published.',
    );
  });

  it('uses the description placeholder when the course description is empty', () => {
    mockOutline({
      data: {
        ...outline,
        course: { ...outline.course, description: '' },
      },
    });

    renderPage();

    expect(screen.getByText('No description yet.')).toBeInTheDocument();
  });

  it('confirms before archiving the course from the curriculum page', async () => {
    const user = userEvent.setup();
    mockOutline();
    updateStatusMutateAsync.mockResolvedValue({ ...outline.course, status: 'ARCHIVED' });

    renderPage();
    await user.click(screen.getByRole('button', { name: 'Archive' }));
    await user.click(screen.getByRole('button', { name: 'Confirm Archive' }));

    expect(updateStatusMutateAsync).toHaveBeenCalledWith({
      id: 'course-1',
      status: 'ARCHIVED',
    });
  });

  it('collapses and expands all modules', async () => {
    const user = userEvent.setup();
    mockOutline();

    renderPage();

    const collapseButton = screen.getByRole('button', { name: 'Collapse all' });
    expect(collapseButton).toBeEnabled();
    await user.click(collapseButton);
    expect(screen.getByText('How plants make food')).not.toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(screen.getByText('How plants make food')).toBeInTheDocument();
  });

  it('shows an empty state when the course has no modules', () => {
    mockOutline({ data: { ...outline, modules: [] } });

    renderPage();

    expect(screen.getByText('No modules yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add first module' })).toBeInTheDocument();
    expect(screen.getByText('Modules', { selector: 'dt' }).nextElementSibling).toHaveTextContent(
      '0',
    );
    expect(screen.getByText('Lessons', { selector: 'dt' }).nextElementSibling).toHaveTextContent(
      '0',
    );
  });

  it('creates a module with a trimmed title', async () => {
    const user = userEvent.setup();
    mockOutline({ data: { ...outline, modules: [] } });
    createModuleMutateAsync.mockResolvedValue({});

    renderPage();
    await user.click(screen.getByRole('button', { name: 'Add module' }));
    await user.type(screen.getByRole('textbox', { name: 'Title' }), '  Matter  ');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Add module' }),
    );

    expect(createModuleMutateAsync).toHaveBeenCalledWith({
      courseId: 'course-1',
      body: { title: 'Matter' },
    });
  });

  it('adds one module when the form is submitted twice', async () => {
    const user = userEvent.setup();
    mockOutline();
    createModuleMutateAsync.mockReturnValue(new Promise(() => undefined));

    renderPage();
    await user.click(screen.getByRole('button', { name: 'Add module' }));
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Forces');
    await user.dblClick(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Add module' }),
    );

    expect(createModuleMutateAsync).toHaveBeenCalledOnce();
  });

  it('opens the Add module dialog for a new course', () => {
    mockOutline({ data: { ...outline, modules: [] } });
    renderPage({ addModule: true });
    expect(screen.getByRole('dialog', { name: 'Add module' })).toBeInTheDocument();
  });

  it('reorders lessons by dragging, without moving the module', () => {
    mockOutline();
    renderPage();
    const [, firstLesson] = screen.getAllByTitle('Drag to reorder');
    fireEvent.dragStart(firstLesson, { dataTransfer: { setData: vi.fn() } });
    const target = screen.getByText('Teaching notes: lab setup');
    fireEvent.dragOver(target);
    fireEvent.drop(target);

    expect(reorderLessonsMutate).toHaveBeenCalledWith(
      {
        courseId: 'course-1',
        moduleId: 'module-1',
        body: { lessonIds: ['lesson-2', 'lesson-1'] },
      },
      expect.anything(),
    );
    expect(reorderModulesMutate).not.toHaveBeenCalled();
  });

  it('validates an empty module title before calling the API', async () => {
    const user = userEvent.setup();
    mockOutline({ data: { ...outline, modules: [] } });

    renderPage();
    await user.click(screen.getByRole('button', { name: 'Add module' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Add module' }),
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Enter a module title.');
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveAttribute('aria-invalid', 'true');
    expect(createModuleMutateAsync).not.toHaveBeenCalled();
  });

  it('shows API errors in the module form without closing it', async () => {
    const user = userEvent.setup();
    mockOutline({ data: { ...outline, modules: [] } });
    createModuleMutateAsync.mockRejectedValue(new Error('Request failed'));

    renderPage();
    await user.click(screen.getByRole('button', { name: 'Add module' }));
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Matter');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Add module' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong. Please try again, and contact support if it keeps happening.',
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('edits a module title', async () => {
    const user = userEvent.setup();
    mockOutline();
    updateModuleMutateAsync.mockResolvedValue({});

    renderPage();
    await user.click(screen.getByRole('button', { name: 'Actions for module Plants & Energy' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit module' }));
    const titleInput = screen.getByRole('textbox', { name: 'Title' });
    await user.clear(titleInput);
    await user.type(titleInput, 'Plant Science');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(updateModuleMutateAsync).toHaveBeenCalledWith({
      id: 'module-1',
      body: { title: 'Plant Science' },
    });
  });

  it('reorders modules using the complete module order', async () => {
    const user = userEvent.setup();
    const twoModuleOutline: CourseOutline = {
      ...outline,
      modules: [
        ...outline.modules,
        { id: 'module-2', title: 'Matter', position: 2, status: 'DRAFT', lessons: [] },
      ],
    };
    mockOutline({ data: twoModuleOutline });

    renderPage();
    await user.click(screen.getByRole('button', { name: 'Actions for module Plants & Energy' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Move down' }));

    expect(reorderModulesMutate).toHaveBeenCalledWith(
      {
        courseId: 'course-1',
        body: { moduleIds: ['module-2', 'module-1'] },
      },
      expect.anything(),
    );
  });

  it('offers lesson-specific actions in each lesson menu', async () => {
    const user = userEvent.setup();
    mockOutline();

    renderPage();

    expect(screen.getByRole('link', { name: 'How plants make food' })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/lessons\/lesson-1\/edit$/),
    );
    expect(
      screen.getByRole('button', { name: 'Actions for lesson How plants make food' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Actions for lesson Teaching notes: lab setup' }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Actions for lesson How plants make food' }),
    );
    expect(await screen.findByRole('menuitem', { name: 'Edit lesson' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Edit content' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Move up' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: 'Move down' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: 'Archive lesson' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Publish lesson' })).not.toBeInTheDocument();
  });

  it('opens the content editor from the lesson action menu', async () => {
    const user = userEvent.setup();
    mockOutline();

    renderPage();
    await user.click(
      screen.getByRole('button', { name: 'Actions for lesson How plants make food' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Edit content' }));

    expect(await screen.findByText('Lesson editor route')).toBeInTheDocument();
  });

  it('publishes a draft lesson after confirmation', async () => {
    const user = userEvent.setup();
    mockOutline();
    updateLessonStatusMutateAsync.mockResolvedValue({});

    renderPage();
    await user.click(
      screen.getByRole('button', { name: 'Actions for lesson Teaching notes: lab setup' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Publish lesson' }));

    expect(screen.getByText('Publish “Teaching notes: lab setup”?')).toBeInTheDocument();
    expect(screen.getByText(/module must be published first/)).toBeInTheDocument();
    expect(screen.getByText(/This lesson is empty/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm Publish lesson' }));

    expect(updateLessonStatusMutateAsync).toHaveBeenCalledWith({
      id: 'lesson-2',
      status: 'ACTIVE',
    });
    expect(toastSuccess).toHaveBeenCalledWith('Lesson published');
  });

  it('allows archived lessons to be published again', async () => {
    const user = userEvent.setup();
    mockOutline({
      data: {
        ...outline,
        modules: [
          {
            ...outline.modules[0],
            lessons: [{ ...outline.modules[0].lessons[0], status: 'ARCHIVED' }],
          },
        ],
      },
    });

    renderPage();
    await user.click(
      screen.getByRole('button', { name: 'Actions for lesson How plants make food' }),
    );

    expect(
      await screen.findByRole('menuitem', { name: 'Publish lesson again' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Archive lesson' })).not.toBeInTheDocument();
  });

  it('edits a lesson title and audience from its action menu', async () => {
    const user = userEvent.setup();
    mockOutline();
    updateLessonMutateAsync.mockResolvedValue({});

    renderPage();
    await user.click(
      screen.getByRole('button', { name: 'Actions for lesson How plants make food' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Edit lesson' }));
    await user.clear(screen.getByRole('textbox', { name: 'Title' }));
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Plant energy');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Audience' }), 'TEACHER_ONLY');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(updateLessonMutateAsync).not.toHaveBeenCalled();
    expect(screen.getByText(/Students will lose access right away/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Confirm Make teachers only' }));

    expect(updateLessonMutateAsync).toHaveBeenCalledWith({
      id: 'lesson-1',
      body: { title: 'Plant energy', audience: 'TEACHER_ONLY' },
    });
    expect(toastSuccess).toHaveBeenCalledWith('Lesson updated');
  });

  it('sends only the lesson fields that were changed', async () => {
    const user = userEvent.setup();
    mockOutline();
    updateLessonMutateAsync.mockResolvedValue({});

    renderPage();
    await user.click(
      screen.getByRole('button', { name: 'Actions for lesson How plants make food' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Edit lesson' }));
    await user.clear(screen.getByRole('textbox', { name: 'Title' }));
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Plant energy');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(updateLessonMutateAsync).toHaveBeenCalledWith({
      id: 'lesson-1',
      body: { title: 'Plant energy' },
    });
  });

  it('sends no request when a lesson is saved unchanged', async () => {
    const user = userEvent.setup();
    mockOutline();

    renderPage();
    await user.click(
      screen.getByRole('button', { name: 'Actions for lesson How plants make food' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Edit lesson' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(updateLessonMutateAsync).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox', { name: 'Title' })).not.toBeInTheDocument();
  });

  it('warns that a lesson with old releases becomes visible to students at once', async () => {
    const user = userEvent.setup();
    mockOutline({
      data: {
        ...outline,
        modules: [
          {
            ...outline.modules[0],
            lessons: [
              { ...outline.modules[0].lessons[0], audience: 'TEACHER_ONLY', releaseCount: 1 },
            ],
          },
        ],
      },
    });

    renderPage();
    await user.click(
      screen.getByRole('button', { name: 'Actions for lesson How plants make food' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Edit lesson' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Audience' }), 'STUDENT');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByText(/Released in 1 delivery\. Students there will see it/)).toBeVisible();
    expect(updateLessonMutateAsync).not.toHaveBeenCalled();
  });

  it('adds a draft lesson to the selected module', async () => {
    const user = userEvent.setup();
    mockOutline({
      data: {
        ...outline,
        modules: [{ ...outline.modules[0], lessons: [] }],
      },
    });
    createLessonMutateAsync.mockResolvedValue({});

    renderPage();
    await user.click(screen.getByRole('button', { name: 'Add lesson' }));
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Plant energy');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Audience' }), 'TEACHER_ONLY');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Add lesson' }),
    );

    expect(createLessonMutateAsync).toHaveBeenCalledWith({
      moduleId: 'module-1',
      body: { title: 'Plant energy', audience: 'TEACHER_ONLY' },
    });
    expect(toastSuccess).toHaveBeenCalledWith('Lesson added as Draft');
  });

  it('reorders lessons using the complete module lesson order', async () => {
    const user = userEvent.setup();
    mockOutline();

    renderPage();
    await user.click(
      screen.getByRole('button', { name: 'Actions for lesson How plants make food' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Move down' }));

    expect(reorderLessonsMutate).toHaveBeenCalledWith(
      {
        courseId: 'course-1',
        moduleId: 'module-1',
        body: { lessonIds: ['lesson-2', 'lesson-1'] },
      },
      expect.anything(),
    );
  });

  it('confirms before archiving a lesson', async () => {
    const user = userEvent.setup();
    mockOutline();
    updateLessonStatusMutateAsync.mockResolvedValue({});

    renderPage();
    await user.click(
      screen.getByRole('button', { name: 'Actions for lesson How plants make food' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Archive lesson' }));
    expect(screen.getByText('Archive “How plants make food”?')).toBeInTheDocument();
    expect(screen.getByText(/^Released in 2 deliveries/)).toBeInTheDocument();
    expect(screen.getByText(/ask teachers to unrelease it first/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm Archive lesson' }));

    expect(updateLessonStatusMutateAsync).toHaveBeenCalledWith({
      id: 'lesson-1',
      status: 'ARCHIVED',
    });
    expect(toastSuccess).toHaveBeenCalledWith('Lesson archived');
  });

  it('confirms before archiving a module', async () => {
    const user = userEvent.setup();
    mockOutline();
    updateModuleStatusMutateAsync.mockResolvedValue({});

    renderPage();
    await user.click(screen.getByRole('button', { name: 'Actions for module Plants & Energy' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Archive module' }));
    expect(
      screen.getByText(/^1 published lesson will be archived too\. 1 of them is released/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm Archive module' }));

    expect(updateModuleStatusMutateAsync).toHaveBeenCalledWith({
      id: 'module-1',
      status: 'ARCHIVED',
    });
  });

  it('publishes a draft module after confirmation', async () => {
    const user = userEvent.setup();
    mockOutline({
      data: {
        ...outline,
        modules: [{ ...outline.modules[0], status: 'DRAFT' }],
      },
    });
    updateModuleStatusMutateAsync.mockResolvedValue({});

    renderPage();
    await user.click(screen.getByRole('button', { name: 'Actions for module Plants & Energy' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Publish module' }));

    expect(screen.getByText('Publish “Plants & Energy”?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm Publish module' }));

    expect(updateModuleStatusMutateAsync).toHaveBeenCalledWith({
      id: 'module-1',
      status: 'ACTIVE',
    });
    expect(toastSuccess).toHaveBeenCalledWith('Module published');
  });

  it('shows a loading state while the outline is loading', () => {
    mockOutline({ data: undefined, isPending: true });

    renderPage();

    expect(screen.getByRole('status', { name: 'Loading course curriculum' })).toBeInTheDocument();
  });

  it('shows an error and allows retrying', async () => {
    const user = userEvent.setup();
    const refetch = vi.fn();
    mockOutline({ data: undefined, error: new Error('Request failed'), isError: true, refetch });

    renderPage();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Something went wrong. Please try again, and contact support if it keeps happening.',
    );

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('keeps existing curriculum visible when a background refresh fails', async () => {
    const user = userEvent.setup();
    const refetch = vi.fn();
    mockOutline({ refetch });

    const { rerender } = renderPage();
    mockOutline({ error: new Error('Refresh failed'), isError: true, refetch });
    rerender(pageElement());

    expect(screen.getByRole('heading', { name: 'Plants & Energy' })).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Something went wrong. Please try again, and contact support if it keeps happening.',
    );
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('deletes a module after confirmation', async () => {
    const user = userEvent.setup();
    mockOutline();
    deleteModuleMock.mockResolvedValue(null);
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Actions for module Plants & Energy' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete module' }));
    expect(deleteModuleMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Confirm Delete' }));

    expect(deleteModuleMock).toHaveBeenCalledExactlyOnceWith('module-1');
    expect(toastSuccess).toHaveBeenCalledWith('Module deleted');
  });

  it('explains why a module in use cannot be deleted', async () => {
    const user = userEvent.setup();
    mockOutline();
    deleteModuleMock.mockRejectedValue(new ApiError(409, 'x', { code: 'RESOURCE_IN_USE' }));
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Actions for module Plants & Energy' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete module' }));
    await user.click(screen.getByRole('button', { name: 'Confirm Delete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('This module has lessons');
  });

  it('deletes the chosen lesson after confirmation', async () => {
    const user = userEvent.setup();
    mockOutline();
    deleteLessonMock.mockResolvedValue(null);
    renderPage();

    await user.click(
      screen.getByRole('button', { name: 'Actions for lesson Teaching notes: lab setup' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Delete lesson' }));
    await user.click(screen.getByRole('button', { name: 'Confirm Delete' }));

    expect(deleteLessonMock).toHaveBeenCalledExactlyOnceWith('lesson-2');
    expect(toastSuccess).toHaveBeenCalledWith('Lesson deleted');
  });

  it('explains that a lesson with content cannot be deleted', async () => {
    const user = userEvent.setup();
    mockOutline();
    deleteLessonMock.mockRejectedValue(new ApiError(409, 'x', { code: 'RESOURCE_IN_USE' }));
    renderPage();

    await user.click(
      screen.getByRole('button', { name: 'Actions for lesson How plants make food' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Delete lesson' }));
    await user.click(screen.getByRole('button', { name: 'Confirm Delete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('This lesson still has content');
  });
});
