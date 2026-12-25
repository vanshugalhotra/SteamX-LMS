import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';

const mocks = vi.hoisted(() => ({
  useDelivery: vi.fn(),
  useActiveAssignmentTemplates: vi.fn(),
  useAssignmentDefaults: vi.fn(),
  useVisibleAssignmentTemplate: vi.fn(),
  copy: vi.fn(),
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
vi.mock('../queries', () => ({
  useCreateDeliveryAssignmentFromTemplate: () => ({
    mutateAsync: mocks.copy,
    isPending: false,
  }),
}));

import { TeacherAssignmentTemplatePage } from './TeacherAssignmentTemplatePage';

const delivery = {
  id: 'delivery-1',
  course: { id: 'course-1', title: 'Robotics' },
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
      allowedTypes: ['PDF', 'IMAGE', 'PRESENTATION'],
    },
    feedback: { maxLength: 5000 },
  },
};

function renderPage(path = PATHS.teacher.deliveryAssignmentTemplate('delivery-1')) {
  return render(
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
    </TestRouter>,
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
    mocks.copy.mockResolvedValue({ id: 'assignment-2' });
    mocks.listRefetch.mockReset();
    mocks.templateRefetch.mockReset();
    mocks.defaultsRefetch.mockReset();
  });

  it('requests only ACTIVE templates for the loaded delivery course', async () => {
    renderPage();
    expect(await screen.findByText('Design reflection')).toBeInTheDocument();
    expect(mocks.useActiveAssignmentTemplates).toHaveBeenCalledWith('course-1', true);
    expect(screen.getAllByRole('radio')).toHaveLength(1);
  });

  it('shows loading and empty template states', async () => {
    setListState({ data: undefined, isPending: true });
    const loading = renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Loading active templates');
    loading.unmount();

    setListState({ data: [] });
    renderPage();
    expect(
      await screen.findByText('No active templates are available for this course.'),
    ).toBeInTheDocument();
  });

  it('offers retry on a transient list failure', async () => {
    const user = userEvent.setup();
    setListState({ data: undefined, isError: true, error: new Error('network') });
    renderPage();
    expect(
      await screen.findByText(
        'Something went wrong. Please try again, and contact support if it keeps happening.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mocks.listRefetch).toHaveBeenCalledOnce();
  });

  it.each([
    [403, "You don't have access to this."],
    [
      404,
      "We couldn't find what you were looking for. It may have been removed, or you may not have access.",
    ],
  ])(
    'renders template list status %s without offering an invalid retry',
    async (status, message) => {
      setListState({
        data: undefined,
        isError: true,
        error: new ApiError(status, 'Request failed'),
      });
      renderPage();
      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    },
  );

  it.each([
    [403, "You don't have access to this."],
    [
      404,
      "We couldn't find what you were looking for. It may have been removed, or you may not have access.",
    ],
  ])('shows a selected-template status %s without an invalid retry', async (status, message) => {
    mocks.useVisibleAssignmentTemplate.mockImplementation(() => ({
      data: undefined,
      isPending: false,
      isError: true,
      error: new ApiError(status, 'Request failed'),
      refetch: mocks.templateRefetch,
    }));
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('radio', { name: 'Use Design reflection' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('does not request templates for an inactive delivery', () => {
    mocks.useDelivery.mockReturnValue({
      data: { ...delivery, status: 'INACTIVE' },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderPage();
    expect(
      screen.getByText('Templates can only be used with an active delivery.'),
    ).toBeInTheDocument();
    expect(mocks.useActiveAssignmentTemplates).toHaveBeenCalledWith('course-1', false);
  });

  it('sends only supported copy overrides, navigates on success, and exposes back navigation', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(
      within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', {
        name: 'Assignments',
      }),
    ).toHaveAttribute('href', PATHS.teacher.deliveryAssignments('delivery-1'));
    await user.click(await screen.findByRole('radio', { name: 'Use Design reflection' }));
    expect(await screen.findByText('Copy details')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Title override' }), 'My reflection');
    await user.type(screen.getByRole('textbox', { name: 'Description override' }), 'My notes');
    const due = screen.getByLabelText('Due date');
    await user.type(due, '2026-12-24T10:00');
    await user.click(screen.getByRole('checkbox', { name: 'Allow resubmission' }));
    await user.click(screen.getByRole('switch', { name: 'Customize rubric' }));
    await user.clear(screen.getByRole('textbox', { name: 'Category 1' }));
    await user.type(screen.getByRole('textbox', { name: 'Category 1' }), 'Reasoning');
    await user.click(screen.getByRole('button', { name: 'Create assignment' }));

    await waitFor(() => {
      expect(mocks.copy).toHaveBeenCalledWith({
        deliveryId: 'delivery-1',
        payload: {
          templateId: 'template-1',
          title: 'My reflection',
          description: 'My notes',
          dueAt: new Date('2026-12-24T10:00').toISOString(),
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

  it('explains duplicate-copy and subscription errors without clearing form state', async () => {
    const user = userEvent.setup();
    mocks.copy.mockRejectedValueOnce(
      new ApiError(409, 'Duplicate', {
        code: 'TEMPLATE_ALREADY_PUBLISHED_TO_DELIVERY',
      }),
    );
    renderPage();
    await user.click(await screen.findByRole('radio', { name: 'Use Design reflection' }));
    const titleInput = await screen.findByRole('textbox', { name: 'Title override' });
    await user.type(titleInput, 'Keep this override');
    await user.click(screen.getByRole('button', { name: 'Create assignment' }));
    expect(
      await screen.findByText('This template has already been copied to this delivery.'),
    ).toBeInTheDocument();
    expect(titleInput).toHaveValue('Keep this override');

    mocks.copy.mockRejectedValueOnce(
      new ApiError(409, 'Inactive', { code: 'DELIVERY_NOT_ACTIVE' }),
    );
    await user.click(screen.getByRole('button', { name: 'Create assignment' }));
    expect(
      await screen.findByText('This delivery is no longer active. Return to its assignment list.'),
    ).toBeInTheDocument();

    mocks.copy.mockRejectedValueOnce(
      new ApiError(403, 'Expired', { code: 'SUBSCRIPTION_EXPIRED' }),
    );
    await user.click(screen.getByRole('button', { name: 'Create assignment' }));
    expect(
      await screen.findByText('The course subscription has expired. Contact your administrator.'),
    ).toBeInTheDocument();
  });

  it('handles a missing delivery route parameter and links back to deliveries', async () => {
    const user = userEvent.setup();
    renderPage('/steamx/teacher/deliveries/assignments/use-template');
    expect(screen.getByText('Delivery not found.')).toBeInTheDocument();
    const back = within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', {
      name: 'Deliveries',
    });
    expect(back).toHaveAttribute('href', PATHS.teacher.deliveries);
    await user.click(back);
    expect(await screen.findByText('Deliveries index')).toBeInTheDocument();
  });
});
