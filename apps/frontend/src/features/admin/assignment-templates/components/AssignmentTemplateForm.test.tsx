import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssignmentTemplate } from '../model/types';

const mocks = vi.hoisted(() => ({
  useCourses: vi.fn(),
  useCourse: vi.fn(),
  useCourseOutline: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  defaults: vi.fn(),
}));

vi.mock('@/features/admin/courses/queries', () => ({
  useCourses: mocks.useCourses,
  useCourse: mocks.useCourse,
  useCourseOutline: mocks.useCourseOutline,
}));
vi.mock('../queries', () => ({
  useCreateAssignmentTemplate: () => ({ isPending: false, mutateAsync: mocks.create }),
  useUpdateAssignmentTemplate: () => ({ isPending: false, mutateAsync: mocks.update }),
  useAssignmentDefaults: () => ({
    data: {
      limits: {
        maxItems: 50,
        promptMaxLength: 5000,
        options: { min: 2, max: 6, textMaxLength: 500 },
        text: { maxLength: 20000 },
        fileUpload: {
          minFiles: 1,
          maxFiles: 5,
          minSizeMb: 1,
          maxSizeMb: 25,
          allowedTypes: ['PDF', 'IMAGE', 'PRESENTATION'],
        },
      },
    },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock('@/features/admin/modules/lessons/hooks/useUnsavedChangesGuard', () => ({
  useUnsavedChangesGuard: () => ({ state: 'unblocked' }),
}));

import { AssignmentTemplateForm } from './AssignmentTemplateForm';

const outline = {
  data: {
    modules: [
      {
        id: 'module-1',
        title: 'Sensors',
        lessons: [{ id: 'lesson-1', title: 'Light' }],
      },
    ],
  },
  isPending: false,
  isError: false,
  refetch: vi.fn(),
};

function renderForm(template?: AssignmentTemplate) {
  return render(
    <MemoryRouter>
      <AssignmentTemplateForm template={template} onDone={vi.fn()} onCancel={vi.fn()} />
    </MemoryRouter>,
  );
}

describe('AssignmentTemplateForm', () => {
  beforeEach(() => {
    mocks.useCourses.mockReturnValue({
      data: { items: [{ id: 'course-1', title: 'Robotics' }] },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    mocks.useCourse.mockReturnValue({ data: { id: 'course-1', title: 'Robotics' } });
    mocks.useCourseOutline.mockReturnValue(outline);
    mocks.create.mockResolvedValue({ id: 'template-1' });
    mocks.update.mockResolvedValue({ id: 'template-1' });
  });

  it('renders required validation and prevents an empty create', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('Select a course')).toBeInTheDocument();
    expect(await screen.findByText('Enter a template title')).toBeInTheDocument();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('resets dependent selectors and sends the correct create payload', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('combobox', { name: 'Course *' }));
    await user.click(await screen.findByRole('option', { name: 'Robotics' }));
    await user.click(screen.getByRole('combobox', { name: 'Module (optional)' }));
    await user.click(await screen.findByRole('option', { name: 'Sensors' }));
    expect(screen.getByRole('combobox', { name: 'Lesson (optional)' })).toHaveValue('');
    await user.click(screen.getByRole('combobox', { name: 'Lesson (optional)' }));
    await user.click(await screen.findByRole('option', { name: 'Light' }));
    expect(screen.getByRole('combobox', { name: 'Module (optional)' })).toHaveValue('');
    await user.type(screen.getByRole('textbox', { name: 'Title *' }), 'Reflection');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(mocks.create).toHaveBeenCalledWith({
      courseId: 'course-1',
      lessonId: 'lesson-1',
      title: 'Reflection',
      description: null,
      blueprint: {
        items: [],
        rubric: null,
        allowResubmission: false,
      },
    });
  });

  it('renders archived templates as read-only', () => {
    renderForm({
      id: 'template-1',
      courseId: 'course-1',
      moduleId: 'module-1',
      lessonId: null,
      title: 'Archived',
      description: null,
      status: 'ARCHIVED',
      itemCount: 0,
      itemTypes: [],
      hasRubric: false,
      allowResubmission: false,
      createdAt: '',
      updatedAt: '',
      createdById: null,
      blueprint: { items: [], rubric: null, allowResubmission: false },
    });
    expect(screen.getByText('This archived template is read-only.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Title *' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Module (optional)' })).toBeDisabled();
  });

  it('adds, reorders, and removes blueprint items', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'Text' }));
    await user.click(screen.getByRole('button', { name: 'File upload' }));
    expect(screen.getByText('Item 1')).toBeInTheDocument();
    expect(screen.getByText('Item 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Move item 2 up' }));
    await user.click(screen.getByRole('button', { name: 'Remove item 1' }));
    expect(screen.getAllByText(/Item \d/)).toHaveLength(1);
  });

  it('adds single-choice options and selects exactly one correct answer', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'Single choice' }));
    await user.click(screen.getByRole('button', { name: 'Add option' }));
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(3);
    await user.click(radios[1]);
    expect(radios[1]).toBeChecked();
  });

  it('creates a template atomically with a text blueprint and no client IDs', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('combobox', { name: 'Course *' }));
    await user.click(await screen.findByRole('option', { name: 'Robotics' }));
    await user.type(screen.getByRole('textbox', { name: 'Title *' }), 'Blueprint draft');
    await user.click(screen.getByRole('button', { name: 'Text' }));
    await user.type(screen.getByRole('textbox', { name: /Prompt/ }), 'Describe the robot');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(mocks.create).toHaveBeenCalledWith({
      courseId: 'course-1',
      title: 'Blueprint draft',
      description: null,
      blueprint: {
        items: [
          {
            type: 'TEXT',
            prompt: 'Describe the robot',
            config: { maxLength: 20000 },
          },
        ],
        rubric: null,
        allowResubmission: false,
      },
    });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('prevents duplicate save submissions', async () => {
    const user = userEvent.setup();
    let resolveCreate: ((value: { id: string }) => void) | undefined;
    mocks.create.mockImplementationOnce(
      () =>
        new Promise<{ id: string }>((resolve) => {
          resolveCreate = resolve;
        }),
    );
    renderForm();
    await user.click(screen.getByRole('combobox', { name: 'Course *' }));
    await user.click(await screen.findByRole('option', { name: 'Robotics' }));
    await user.type(screen.getByRole('textbox', { name: 'Title *' }), 'Duplicate check');
    const save = screen.getByRole('button', { name: 'Save draft' });
    await user.click(save);
    await user.click(save);
    expect(mocks.create).toHaveBeenCalledTimes(1);
    resolveCreate?.({ id: 'template-1' });
  });

  it('prevents mixed single-choice and text blueprints', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'Single choice' }));
    expect(screen.getByRole('button', { name: 'Text' })).toBeDisabled();
  });
});
