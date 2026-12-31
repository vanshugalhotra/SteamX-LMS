import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { inOneWeek } from '@/test/in-one-week';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';

const mocks = vi.hoisted(() => ({
  useDelivery: vi.fn(),
  useActiveAssignmentTemplates: vi.fn(),
  useAssignmentDefaults: vi.fn(),
  useVisibleAssignmentTemplate: vi.fn(),
  copy: vi.fn(),
  publish: vi.fn(),
  fetchExisting: vi.fn(),
  listRefetch: vi.fn(),
  templateRefetch: vi.fn(),
  defaultsRefetch: vi.fn(),
}));

vi.mock('@/features/deliveries/queries', () => ({
  useDelivery: mocks.useDelivery,
}));
vi.mock('@/features/assignments/queries', () => ({
  useActiveAssignmentTemplates: mocks.useActiveAssignmentTemplates,
  useAssignmentDefaults: mocks.useAssignmentDefaults,
  useVisibleAssignmentTemplate: mocks.useVisibleAssignmentTemplate,
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../queries', () => ({
  allDeliveryAssignmentsQueryOptions: () => ({
    queryKey: ['existing'],
    queryFn: mocks.fetchExisting,
  }),
  usePublishDeliveryAssignment: () => ({ mutateAsync: mocks.publish }),
  useCreateDeliveryAssignmentFromTemplate: () => ({
    mutateAsync: mocks.copy,
    isPending: false,
  }),
}));

import { TeacherAssignmentTemplatePage } from './TeacherAssignmentTemplatePage';

const delivery = {
  id: 'delivery-1',
  course: { id: 'course-1', title: 'Robotics', thumbnail: { key: 'robot' } },
  activeStudentCount: 24,
  displayName: 'Robotics - Grade 5',
  status: 'ACTIVE',
  subscriptionActive: true,
};

const summaries = [
  {
    id: 'template-1',
    courseId: 'course-1',
    moduleId: null,
    lessonId: null,
    title: 'Design reflection',
    status: 'ACTIVE',
    itemCount: 1,
    itemTypes: ['TEXT'],
    hasRubric: true,
    allowResubmission: true,
    moduleTitle: null,
    lessonTitle: null,
    createdAt: '',
    updatedAt: '',
  },
];

const rubric = [
  { name: 'Knowledge', description: null },
  { name: 'Thinking', description: null },
  { name: 'Application', description: null },
  { name: 'Communication', description: null },
];

const template = {
  ...summaries[0],
  description: 'Explain your process.',
  createdById: null,
  blueprint: {
    items: [{ type: 'TEXT', prompt: 'Explain your approach', config: { maxLength: 500 } }],
    rubric,
    allowResubmission: true,
  },
};

const defaults = {
  rubric: { size: 4, categories: rubric },
  gradeLevels: [],
  limits: {
    titleMaxLength: 200,
    descriptionMaxLength: 2000,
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
    feedback: { maxLength: 5000 },
  },
};

function renderPage(path = PATHS.teacher.deliveryAssignmentTemplate('delivery-1')) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <TestRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="/steamx/teacher/deliveries/:id/assignments/use-template"
            element={<TeacherAssignmentTemplatePage />}
          />
          <Route
            path="/steamx/teacher/deliveries/:id/assignments/:assignmentId"
            element={<p>Copied assignment detail</p>}
          />
          <Route
            path="/steamx/teacher/deliveries/:id/assignments"
            element={<p>Assignments list</p>}
          />
          <Route path={PATHS.teacher.deliveries} element={<p>Deliveries index</p>} />
          <Route path="*" element={<TeacherAssignmentTemplatePage />} />
        </Routes>
      </TestRouter>
    </QueryClientProvider>,
  );
}

function setListState(state: Record<string, unknown>) {
  mocks.useActiveAssignmentTemplates.mockReturnValue({
    data: summaries,
    isPending: false,
    isError: false,
    refetch: mocks.listRefetch,
    ...state,
  });
}

describe('TeacherAssignmentTemplatePage', () => {
  beforeEach(() => {
    mocks.useDelivery.mockReset();
    mocks.useDelivery.mockReturnValue({
      data: delivery,
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    mocks.useActiveAssignmentTemplates.mockReset();
    setListState({});
    mocks.useAssignmentDefaults.mockReset();
    mocks.useAssignmentDefaults.mockReturnValue({
      data: defaults,
      isPending: false,
      isError: false,
      refetch: mocks.defaultsRefetch,
    });
    mocks.useVisibleAssignmentTemplate.mockReset();
    mocks.useVisibleAssignmentTemplate.mockImplementation((id: string) =>
      id
        ? {
            data: template,
            isPending: false,
            isError: false,
            refetch: mocks.templateRefetch,
          }
        : { data: undefined, isPending: false, isError: false },
    );
    mocks.copy.mockReset();
    mocks.copy.mockResolvedValue({ id: 'assignment-2', title: 'My reflection' });
    mocks.publish.mockReset();
    mocks.fetchExisting.mockReset();
    mocks.fetchExisting.mockResolvedValue([]);
    mocks.listRefetch.mockReset();
    mocks.templateRefetch.mockReset();
    mocks.defaultsRefetch.mockReset();
  });

  it('requests only ACTIVE templates for the loaded delivery course', async () => {
    renderPage();
    expect(await screen.findByText('Design reflection')).toBeInTheDocument();
    expect(mocks.useActiveAssignmentTemplates).toHaveBeenCalledWith('course-1');
    expect(screen.getAllByRole('button', { name: /^Use / })).toHaveLength(1);
  });

  it('does not request templates for an inactive delivery', () => {
    mocks.useDelivery.mockReturnValue({
      data: { ...delivery, status: 'INACTIVE' },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderPage();
    expect(screen.getByText(/This delivery is inactive\./)).toBeInTheDocument();
    expect(mocks.useActiveAssignmentTemplates).not.toHaveBeenCalled();
  });

  it('shows the questions, starts from the template text and sends what was changed', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(
      within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', {
        name: 'Assignments',
      }),
    ).toHaveAttribute('href', PATHS.teacher.deliveryAssignments('delivery-1'));
    await user.click(await screen.findByRole('button', { name: 'Use Design reflection' }));
    expect(await screen.findByText('1. Explain your approach')).toBeInTheDocument();
    const title = screen.getByRole('textbox', { name: /^Title/ });
    expect(title).toHaveValue('Design reflection');
    await user.clear(title);
    await user.type(title, 'My reflection');
    const description = screen.getByRole('textbox', { name: 'Instructions for students' });
    expect(description).toHaveValue('Explain your process.');
    await user.clear(description);
    await user.click(screen.getByLabelText(/^Due date/));
    await user.click(await screen.findByRole('button', { name: 'In 1 week' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Due time' }), '10:00');
    await user.click(screen.getByRole('switch', { name: /^Allow resubmission/ }));
    await user.click(screen.getByRole('switch', { name: 'Customize rubric' }));
    await user.clear(screen.getByRole('textbox', { name: 'Category 1' }));
    await user.type(screen.getByRole('textbox', { name: 'Category 1' }), 'Reasoning');
    await user.click(screen.getByRole('button', { name: 'Save as draft' }));

    await waitFor(() => {
      expect(mocks.copy).toHaveBeenCalledWith({
        deliveryId: 'delivery-1',
        payload: {
          templateId: 'template-1',
          title: 'My reflection',
          description: null,
          dueAt: new Date(new Date(inOneWeek()).setHours(10, 0)).toISOString(),
          allowResubmission: false,
          rubric: [
            { name: 'Reasoning', description: null },
            { name: 'Thinking', description: null },
            { name: 'Application', description: null },
            { name: 'Communication', description: null },
          ],
        },
      });
    });
    expect(await screen.findByText('Copied assignment detail')).toBeInTheDocument();
  });

  it('links a used template to its copy instead of offering it again', async () => {
    mocks.fetchExisting.mockResolvedValue([{ id: 'assignment-9', sourceTemplateId: 'template-1' }]);
    renderPage();
    expect(await screen.findByRole('link', { name: 'Open Design reflection' })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryAssignment('delivery-1', 'assignment-9'),
    );
    expect(screen.queryByRole('button', { name: /^Use / })).not.toBeInTheDocument();
  });

  it('keeps what was typed when the teacher looks at the templates and comes back', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Use Design reflection' }));
    await user.type(await screen.findByRole('textbox', { name: /^Title/ }), ' 2');
    await user.click(screen.getByRole('button', { name: 'Change template' }));
    await user.click(screen.getByRole('button', { name: 'Use Design reflection' }));
    expect(screen.getByRole('textbox', { name: /^Title/ })).toHaveValue('Design reflection 2');
  });

  it('explains duplicate-copy and subscription errors without clearing form state', async () => {
    const user = userEvent.setup();
    mocks.copy.mockRejectedValueOnce(
      new ApiError(409, 'Duplicate', {
        code: 'TEMPLATE_ALREADY_PUBLISHED_TO_DELIVERY',
      }),
    );
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Use Design reflection' }));
    const titleInput = await screen.findByRole('textbox', { name: /^Title/ });
    await user.clear(titleInput);
    await user.type(titleInput, 'Keep this override');
    await user.click(screen.getByRole('button', { name: 'Save as draft' }));
    expect(
      await screen.findByText('This template has already been copied to this delivery.'),
    ).toBeInTheDocument();
    expect(titleInput).toHaveValue('Keep this override');

    mocks.copy.mockRejectedValueOnce(
      new ApiError(409, 'Inactive', { code: 'DELIVERY_NOT_ACTIVE' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save as draft' }));
    expect(await screen.findByText('This delivery is inactive.')).toBeInTheDocument();

    mocks.copy.mockRejectedValueOnce(
      new ApiError(403, 'Expired', { code: 'SUBSCRIPTION_EXPIRED' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save as draft' }));
    expect(
      await screen.findByText("This school's subscription for this course is no longer active."),
    ).toBeInTheDocument();
  });
});
