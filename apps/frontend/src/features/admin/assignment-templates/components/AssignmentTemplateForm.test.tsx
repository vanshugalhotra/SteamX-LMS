import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssignmentTemplate } from '@/features/assignments/model/types';

const mocks = vi.hoisted(() => ({
  useCourses: vi.fn(),
  useSameTitleTemplate: vi.fn(),
  useCourseOutline: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  updateStatus: vi.fn(),
  defaults: vi.fn(),
}));

vi.mock('@/features/admin/courses/queries', () => ({
  useCourses: mocks.useCourses,
  useCourseOutline: mocks.useCourseOutline,
}));
vi.mock('../queries', () => ({
  useSameTitleTemplate: mocks.useSameTitleTemplate,
  useCreateAssignmentTemplate: () => ({ isPending: false, mutateAsync: mocks.create }),
  useUpdateAssignmentTemplate: () => ({ isPending: false, mutateAsync: mocks.update }),
  useUpdateAssignmentTemplateStatus: () => ({
    isPending: false,
    mutateAsync: mocks.updateStatus,
  }),
  useAssignmentDefaults: () => ({
    data: {
      rubric: {
        size: 4,
        categories: [
          { name: 'Knowledge', description: null },
          { name: 'Thinking', description: null },
          { name: 'Application', description: null },
          { name: 'Communication', description: null },
        ],
      },
      gradeLevels: [{ code: '4', letter: 'A' }],
      limits: {
        maxItems: 50,
        promptMaxLength: 5000,
        options: { min: 2, max: 6, textMaxLength: 500 },
        rubric: { nameMaxLength: 60, descriptionMaxLength: 500 },
        text: { maxLength: 20000 },
        fileUpload: {
          minFiles: 1,
          maxFiles: 5,
          minSizeMb: 1,
          maxSizeMb: 25,
          allowedTypes: ['PDF', 'IMAGE'],
        },
        feedback: { maxLength: 500 },
      },
    },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

import { AssignmentTemplateForm } from './AssignmentTemplateForm';

const outline = {
  data: {
    modules: [
      {
        id: 'module-1',
        title: 'Sensors',
        status: 'ACTIVE',
        lessons: [
          { id: 'lesson-1', title: 'Light', status: 'DRAFT', audience: 'STUDENT' },
          { id: 'lesson-2', title: 'Answers', status: 'ACTIVE', audience: 'TEACHER_ONLY' },
        ],
      },
    ],
  },
  isPending: false,
  isError: false,
  refetch: vi.fn(),
};

function renderForm(
  template?: AssignmentTemplate,
  activeView: 'build' | 'preview' = 'build',
  onDone = vi.fn(),
) {
  return render(
    <TestRouter>
      <AssignmentTemplateForm
        template={template}
        activeView={activeView}
        onDone={onDone}
        onCancel={vi.fn()}
      />
    </TestRouter>,
  );
}

describe('AssignmentTemplateForm', () => {
  beforeEach(() => {
    mocks.useCourses.mockReturnValue({
      data: {
        items: [
          { id: 'course-1', title: 'Robotics', status: 'ACTIVE' },
          { id: 'course-2', title: 'Coding', status: 'DRAFT' },
          { id: 'course-3', title: 'Old', status: 'ARCHIVED' },
        ],
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    mocks.useSameTitleTemplate.mockReturnValue(undefined);
    mocks.useCourseOutline.mockReturnValue(outline);
    mocks.create.mockResolvedValue({ id: 'template-1' });
    mocks.update.mockResolvedValue({ id: 'template-1' });
    mocks.updateStatus.mockResolvedValue({ id: 'template-1', status: 'ACTIVE' });
  });

  it('renders required validation and prevents an empty create', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('Select a course')).toBeInTheDocument();
    expect(await screen.findByText('Enter a template title')).toBeInTheDocument();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('attaches to a lesson from one list, without teacher-only lessons', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('combobox', { name: 'Course *' }));
    await user.click(await screen.findByRole('option', { name: 'Robotics' }));
    await user.click(screen.getByRole('combobox', { name: 'Attach to' }));
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Whole course',
      'Sensors',
      'Sensors › Light (Draft)',
    ]);
    await user.click(screen.getByRole('option', { name: 'Sensors › Light (Draft)' }));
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
      courseTitle: 'Robotics',
      moduleTitle: null,
      lessonTitle: null,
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
    expect(screen.getByRole('textbox', { name: 'Attached to' })).toBeDisabled();
  });

  it('keeps rubric categories read-only for archived templates', () => {
    renderForm({
      id: 'template-1',
      courseId: 'course-1',
      moduleId: null,
      lessonId: null,
      courseTitle: 'Robotics',
      moduleTitle: null,
      lessonTitle: null,
      title: 'Archived rubric',
      description: null,
      status: 'ARCHIVED',
      itemCount: 1,
      itemTypes: ['TEXT'],
      hasRubric: true,
      allowResubmission: false,
      createdAt: '',
      updatedAt: '',
      createdById: null,
      blueprint: {
        items: [{ type: 'TEXT', prompt: 'Explain', config: { maxLength: 500 } }],
        rubric: [
          { name: 'Knowledge', description: null },
          { name: 'Thinking', description: null },
          { name: 'Application', description: null },
          { name: 'Communication', description: null },
        ],
        allowResubmission: false,
      },
    });
    expect(screen.getByRole('switch', { name: 'Include rubric' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('textbox', { name: 'Category 1' })).toBeDisabled();
    expect(screen.getAllByRole('textbox', { name: 'What it looks for' })[0]).toBeDisabled();
  });

  it('adds, reorders, and removes blueprint items', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'Text' }));
    await user.click(screen.getByRole('button', { name: 'File upload' }));
    expect(screen.getByText('Question 1')).toBeInTheDocument();
    expect(screen.getByText('Question 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Move question 2 up' }));
    await user.click(screen.getByRole('button', { name: 'Remove question 1' }));
    expect(screen.getAllByText(/^Question \d$/)).toHaveLength(1);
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
    await user.type(
      screen.getByRole('textbox', { name: 'Question (required)' }),
      'Describe the robot',
    );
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

  it('renders four rubric categories and validates names', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('switch', { name: 'Include rubric' }));
    expect(screen.getAllByText(/Category \d/)).toHaveLength(4);
    const names = [
      screen.getByRole('textbox', { name: 'Category 1' }),
      screen.getByRole('textbox', { name: 'Category 2' }),
      screen.getByRole('textbox', { name: 'Category 3' }),
      screen.getByRole('textbox', { name: 'Category 4' }),
    ];
    await user.clear(names[0]);
    await user.type(screen.getByRole('textbox', { name: 'Title *' }), 'Rubric draft');
    await user.click(screen.getByRole('combobox', { name: 'Course *' }));
    await user.click(await screen.findByRole('option', { name: 'Robotics' }));
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('Enter a category name')).toBeInTheDocument();
  });

  it('saves once a rubric name error is fixed', async () => {
    mocks.create.mockClear();
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('combobox', { name: 'Course *' }));
    await user.click(await screen.findByRole('option', { name: 'Robotics' }));
    await user.type(screen.getByRole('textbox', { name: 'Title *' }), 'Rubric draft');
    await user.click(screen.getByRole('switch', { name: 'Include rubric' }));
    await user.clear(screen.getByRole('textbox', { name: 'Category 1' }));
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('Enter a category name')).toBeInTheDocument();
    expect(mocks.create).not.toHaveBeenCalled();

    await user.type(screen.getByRole('textbox', { name: 'Category 1' }), 'Knowledge');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(mocks.create).toHaveBeenCalledTimes(1);
  });

  it('opens the saved draft when activating a new template fails', async () => {
    mocks.create.mockClear();
    mocks.updateStatus.mockRejectedValueOnce(new Error('nope'));
    const onDone = vi.fn();
    const user = userEvent.setup();
    renderForm(undefined, 'build', onDone);
    await user.click(screen.getByRole('combobox', { name: 'Course *' }));
    await user.click(await screen.findByRole('option', { name: 'Robotics' }));
    await user.type(screen.getByRole('textbox', { name: 'Title *' }), 'Draft only');
    await user.click(screen.getByRole('button', { name: 'Text' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Question (required)' }),
      'Describe the robot',
    );
    await user.click(screen.getByRole('button', { name: 'Activate' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Activate' }),
    );
    expect(onDone).toHaveBeenCalledWith('template-1');
    expect(mocks.create).toHaveBeenCalledTimes(1);
  });

  it('does not create a template that cannot be activated for lack of items', async () => {
    mocks.create.mockClear();
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('combobox', { name: 'Course *' }));
    await user.click(await screen.findByRole('option', { name: 'Robotics' }));
    await user.type(screen.getByRole('textbox', { name: 'Title *' }), 'Empty');
    await user.click(screen.getByRole('button', { name: 'Activate' }));
    expect(
      await screen.findByText('Add at least one question', { selector: 'p' }),
    ).toBeInTheDocument();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('preserves update fields when saving a rubric', async () => {
    const user = userEvent.setup();
    renderForm({
      id: 'template-1',
      courseId: 'course-1',
      moduleId: null,
      lessonId: null,
      courseTitle: 'Robotics',
      moduleTitle: null,
      lessonTitle: null,
      title: 'Existing',
      description: 'Instructions',
      status: 'ACTIVE',
      itemCount: 1,
      itemTypes: ['TEXT'],
      hasRubric: false,
      allowResubmission: true,
      createdAt: '',
      updatedAt: '',
      createdById: null,
      blueprint: {
        items: [{ type: 'TEXT', prompt: 'Explain', config: { maxLength: 500 } }],
        rubric: null,
        allowResubmission: true,
      },
    });
    await user.click(screen.getByRole('switch', { name: 'Include rubric' }));
    await user.click(screen.getByRole('textbox', { name: 'Title *' }));
    await user.keyboard('{Control>}a{/Control}Updated');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(mocks.update).toHaveBeenCalledTimes(1);
  });

  it('keeps edited questions, and the rubric from elsewhere, when newer data arrives', async () => {
    const user = userEvent.setup();
    const rubric = ['One', 'Two', 'Three', 'Four'].map((name) => ({ name, description: null }));
    const template = (second: string, deliveryCount: number): AssignmentTemplate => ({
      id: 'template-1',
      courseId: 'course-1',
      moduleId: null,
      lessonId: null,
      courseTitle: 'Robotics',
      moduleTitle: null,
      lessonTitle: null,
      title: 'Existing',
      description: null,
      status: 'DRAFT',
      itemCount: 2,
      itemTypes: ['TEXT'],
      hasRubric: true,
      allowResubmission: false,
      createdAt: '',
      updatedAt: '',
      createdById: null,
      deliveryCount,
      blueprint: {
        items: ['First', 'Second'].map((prompt) => ({
          type: 'TEXT',
          prompt,
          config: { maxLength: 500 },
        })),
        rubric: rubric.map((category, i) => (i === 1 ? { ...category, name: second } : category)),
        allowResubmission: false,
      },
    });
    const page = (value: AssignmentTemplate) => (
      <TestRouter>
        <AssignmentTemplateForm template={value} onCancel={vi.fn()} />
      </TestRouter>
    );
    const view = render(page(template('Two', 0)));
    await user.click(screen.getByRole('button', { name: 'Remove question 2' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Remove question 2?' })).getByRole('button', {
        name: 'Remove',
      }),
    );
    await user.type(screen.getByDisplayValue('First'), ' edited');

    view.rerender(page(template('Theirs', 1)));
    expect(screen.getByDisplayValue('First edited')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Second')).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('Theirs')).toBeInTheDocument();

    await user.type(screen.getByDisplayValue('One'), '!');
    expect(screen.getByDisplayValue('Theirs')).toBeInTheDocument();
  });

  it('explains that single choice has no rubric', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'Single choice' }));
    expect(screen.queryByRole('switch', { name: 'Include rubric' })).not.toBeInTheDocument();
    expect(screen.getByText(/graded automatically, so there is no rubric/)).toBeInTheDocument();
  });

  it('saves a single choice draft without a correct answer, but does not activate it', async () => {
    mocks.create.mockClear();
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('combobox', { name: 'Course *' }));
    expect(screen.queryByRole('option', { name: /Old/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: 'Coding (Draft)' }));
    await user.type(screen.getByRole('textbox', { name: 'Title *' }), 'Quiz');
    await user.click(screen.getByRole('button', { name: 'Single choice' }));
    await user.type(screen.getByRole('textbox', { name: 'Question (required)' }), 'Which one?');
    await user.type(screen.getByRole('textbox', { name: 'Option 1 text' }), 'Same');
    await user.type(screen.getByRole('textbox', { name: 'Option 2 text' }), 'same');
    expect(screen.getByText('Options 1 and 2 are the same.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Activate' }));
    expect(await screen.findByText('Select the correct answer')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(mocks.create).toHaveBeenCalledTimes(1);
  });

  it('asks before removing a question that has text', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'Text' }));
    await user.type(screen.getByRole('textbox', { name: 'Question (required)' }), 'Explain');
    await user.click(screen.getByRole('button', { name: 'Remove question 1' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remove question 1?' });
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));
    expect(screen.getByText('Add your first question')).toBeInTheDocument();
  });

  it('keeps rubric text while the switch is off', async () => {
    const user = userEvent.setup();
    renderForm();
    const toggle = screen.getByRole('switch', { name: 'Include rubric' });
    await user.click(toggle);
    await user.type(screen.getByRole('textbox', { name: 'Category 1' }), ' of robots');
    await user.click(toggle);
    await user.click(toggle);
    expect(screen.getByRole('textbox', { name: 'Category 1' })).toHaveValue('Knowledge of robots');
  });

  it('activates a publishable draft after saving its current blueprint', async () => {
    const user = userEvent.setup();
    renderForm({
      id: 'template-1',
      courseId: 'course-1',
      moduleId: null,
      lessonId: null,
      courseTitle: 'Robotics',
      moduleTitle: null,
      lessonTitle: null,
      title: 'Draft template',
      description: null,
      status: 'DRAFT',
      itemCount: 1,
      itemTypes: ['TEXT'],
      hasRubric: false,
      allowResubmission: false,
      createdAt: '',
      updatedAt: '',
      createdById: null,
      blueprint: {
        items: [{ type: 'TEXT', prompt: 'Explain', config: { maxLength: 500 } }],
        rubric: null,
        allowResubmission: false,
      },
    });
    await user.click(screen.getByRole('button', { name: 'Activate' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Activate' }),
    );
    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.updateStatus).toHaveBeenCalledWith({
      id: 'template-1',
      status: 'ACTIVE',
    });
  });

  it('archives an active template through the lifecycle confirmation', async () => {
    const user = userEvent.setup();
    renderForm({
      id: 'template-1',
      courseId: 'course-1',
      moduleId: null,
      lessonId: null,
      courseTitle: 'Robotics',
      moduleTitle: null,
      lessonTitle: null,
      title: 'Active template',
      description: null,
      status: 'ACTIVE',
      itemCount: 1,
      itemTypes: ['TEXT'],
      hasRubric: false,
      allowResubmission: false,
      createdAt: '',
      updatedAt: '',
      createdById: null,
      blueprint: {
        items: [{ type: 'TEXT', prompt: 'Explain', config: { maxLength: 500 } }],
        rubric: null,
        allowResubmission: false,
      },
    });
    await user.click(screen.getByRole('button', { name: 'Archive' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Archive' }),
    );
    expect(mocks.updateStatus).toHaveBeenCalledWith({
      id: 'template-1',
      status: 'ARCHIVED',
    });
  });

  it('reactivates an archived template through confirmation', async () => {
    const user = userEvent.setup();
    renderForm({
      id: 'template-1',
      courseId: 'course-1',
      moduleId: null,
      lessonId: null,
      courseTitle: 'Robotics',
      moduleTitle: null,
      lessonTitle: null,
      title: 'Archived template',
      description: null,
      status: 'ARCHIVED',
      itemCount: 1,
      itemTypes: ['TEXT'],
      hasRubric: false,
      allowResubmission: false,
      createdAt: '',
      updatedAt: '',
      createdById: null,
      blueprint: {
        items: [{ type: 'TEXT', prompt: 'Explain', config: { maxLength: 500 } }],
        rubric: null,
        allowResubmission: false,
      },
    });
    await user.click(screen.getByRole('button', { name: 'Reactivate' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Reactivate' }),
    );
    expect(mocks.updateStatus).toHaveBeenCalledWith({
      id: 'template-1',
      status: 'ACTIVE',
    });
  });

  it('renders a student preview without answer correctness keys', () => {
    renderForm(
      {
        id: 'template-1',
        courseId: 'course-1',
        moduleId: null,
        lessonId: null,
        courseTitle: 'Robotics',
        moduleTitle: null,
        lessonTitle: null,
        title: 'Preview title',
        description: 'Preview instructions',
        status: 'DRAFT',
        itemCount: 3,
        itemTypes: ['TEXT', 'FILE_UPLOAD'],
        hasRubric: true,
        allowResubmission: false,
        createdAt: '',
        updatedAt: '',
        createdById: null,
        blueprint: {
          items: [
            { type: 'TEXT', prompt: 'Write a response', config: { maxLength: 500 } },
            {
              type: 'FILE_UPLOAD',
              prompt: 'Upload work',
              config: {
                maxFiles: 2,
                maxSizeMb: 10,
                allowedTypes: ['PDF', 'IMAGE'],
              },
            },
          ],
          rubric: [
            { name: 'Knowledge', description: 'Facts' },
            { name: 'Thinking', description: null },
            { name: 'Application', description: null },
            { name: 'Communication', description: null },
          ],
          allowResubmission: false,
        },
      },
      'preview',
    );
    const preview = screen.getByRole('article', { name: 'Student preview' });
    expect(within(preview).getByText('Preview title')).toBeInTheDocument();
    expect(within(preview).getByText('Preview instructions')).toBeInTheDocument();
    expect(within(preview).getByText(/Write a response/)).toBeInTheDocument();
    expect(within(preview).getByText(/Upload work/)).toBeInTheDocument();
    expect(
      within(preview).getByText('PDF or image, up to 2 files, 10 MiB each', { exact: false }),
    ).toBeInTheDocument();
    expect(within(preview).getByText('Knowledge')).toBeInTheDocument();
    expect(preview.textContent).not.toMatch(/isCorrect|answer key/i);
  });

  it('renders single-choice preview options without correctness markers', () => {
    renderForm(
      {
        id: 'template-1',
        courseId: 'course-1',
        moduleId: null,
        lessonId: null,
        courseTitle: 'Robotics',
        moduleTitle: null,
        lessonTitle: null,
        title: 'Choice preview',
        description: null,
        status: 'DRAFT',
        itemCount: 1,
        itemTypes: ['SINGLE_CHOICE'],
        hasRubric: false,
        allowResubmission: false,
        createdAt: '',
        updatedAt: '',
        createdById: null,
        blueprint: {
          items: [
            {
              type: 'SINGLE_CHOICE',
              prompt: 'Which sensor detects light?',
              options: [
                { text: 'Photoresistor', isCorrect: true },
                { text: 'Microphone', isCorrect: false },
              ],
            },
          ],
          rubric: null,
          allowResubmission: false,
        },
      },
      'preview',
    );
    expect(screen.getByText('Photoresistor')).toBeInTheDocument();
    expect(screen.getByText('Microphone')).toBeInTheDocument();
    const preview = screen.getByRole('article', { name: 'Student preview' });
    expect(preview.querySelector('[aria-label*="correct" i]')).not.toBeInTheDocument();
    expect(preview.textContent).not.toMatch(/isCorrect|answer key/i);
  });
});
