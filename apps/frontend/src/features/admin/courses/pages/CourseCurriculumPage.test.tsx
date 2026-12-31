import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { PATHS } from '@/lib/paths';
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
  copyLessonMutateAsync,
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
  copyLessonMutateAsync: vi.fn(),
  updateLessonStatusMutateAsync: vi.fn(),
  reorderLessonsMutate: vi.fn(),
  toastSuccess: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock('../queries', () => ({
  useCourseOutline: useCourseOutlineMock,
  useCourses: () => ({
    data: {
      items: [
        { id: 'course-1', title: 'Science Grade 6', status: 'ACTIVE' },
        { id: 'course-2', title: 'Science Grade 7', status: 'DRAFT' },
      ],
    },
    isPending: false,
    isError: false,
  }),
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
  useCopyLesson: () => ({ mutateAsync: copyLessonMutateAsync, isPending: false }),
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
    thumbnail: { key: 'plant' },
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
    copyLessonMutateAsync.mockReset();
    updateLessonStatusMutateAsync.mockReset();
    reorderLessonsMutate.mockReset();
    toastSuccess.mockReset();
  });

  it('adds one module when the form is submitted twice', async () => {
    const user = userEvent.setup();
    mockOutline();
    createModuleMutateAsync.mockReturnValue(new Promise(() => undefined));

    renderPage();
    await user.click(screen.getByRole('button', { name: 'Add module' }));
    await user.type(screen.getByRole('textbox', { name: 'Title (required)' }), 'Forces');
    await user.dblClick(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Add module' }),
    );

    expect(createModuleMutateAsync).toHaveBeenCalledOnce();
  });

  it('reorders lessons by dragging, without moving the module', async () => {
    mockOutline();
    renderPage();
    const [, firstLesson] = screen.getAllByTitle('Drag to reorder');
    // jsdom has no layout: give the two rows a place, 60px each.
    const rows = ['How plants make food', 'Teaching notes: lab setup'].map((title) =>
      screen.getByText(title).closest('li'),
    );
    rows.forEach((row, index) => {
      if (row) row.getBoundingClientRect = () => new DOMRect(0, index * 60, 300, 60);
    });
    const pointer = { pointerId: 1, isPrimary: true, button: 0 };
    fireEvent.pointerDown(firstLesson, { ...pointer, clientY: 30 });
    fireEvent.pointerMove(window, { ...pointer, clientY: 80 });
    fireEvent.pointerUp(window, { ...pointer, clientY: 80 });

    await waitFor(() => {
      expect(reorderLessonsMutate).toHaveBeenCalled();
    });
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

  it('sends only the lesson fields that were changed', async () => {
    const user = userEvent.setup();
    mockOutline();
    updateLessonMutateAsync.mockResolvedValue({});

    renderPage();
    await user.click(
      screen.getByRole('button', { name: 'Actions for lesson How plants make food' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Edit lesson' }));
    await user.clear(screen.getByRole('textbox', { name: 'Title (required)' }));
    await user.type(screen.getByRole('textbox', { name: 'Title (required)' }), 'Plant energy');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(updateLessonMutateAsync).toHaveBeenCalledWith({
      id: 'lesson-1',
      body: { title: 'Plant energy' },
    });
  });

  it('copies a lesson into a module of another course', async () => {
    const user = userEvent.setup();
    mockOutline();
    const otherOutline: CourseOutline = {
      course: { ...outline.course, id: 'course-2', title: 'Science Grade 7' },
      modules: [
        { id: 'module-7', title: 'Forces', position: 1, status: 'DRAFT', lessons: [] },
        { id: 'module-8', title: 'Old module', position: 2, status: 'ARCHIVED', lessons: [] },
      ],
    };
    useCourseOutlineMock.mockImplementation((id: string) => ({
      data: id === 'course-2' ? otherOutline : outline,
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    }));
    copyLessonMutateAsync.mockResolvedValue({});

    renderPage();
    await user.click(
      screen.getByRole('button', { name: 'Actions for lesson How plants make food' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Copy to a module' }));
    await user.click(screen.getByRole('combobox', { name: 'Course (required)' }));
    await user.click(screen.getByRole('option', { name: /Science Grade 7/ }));

    // The module of the first course must not stay chosen.
    await user.click(screen.getByRole('button', { name: 'Copy lesson' }));
    expect(copyLessonMutateAsync).not.toHaveBeenCalled();

    await user.click(screen.getByRole('combobox', { name: 'Module (required)' }));
    expect(screen.queryByRole('option', { name: /Old module/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: /Forces/ }));
    await user.click(screen.getByRole('button', { name: 'Copy lesson' }));

    expect(copyLessonMutateAsync).toHaveBeenCalledExactlyOnceWith({
      id: 'lesson-1',
      moduleId: 'module-7',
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
    expect(screen.queryByRole('textbox', { name: 'Title (required)' })).not.toBeInTheDocument();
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
});
