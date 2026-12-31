import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchAssignmentDefaults } from '@/features/assignments/api/api';
import type { AssignmentDefaults } from '@/features/assignments/model/types';
import { fetchDelivery, fetchDeliveryReleaseOutline } from '@/features/deliveries/api/api';
import type { Delivery } from '@/features/deliveries/model/types';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import { TestRouter } from '@/test/TestRouter';
import { fetchDeliveryAssignment, updateDeliveryAssignment } from '../api/api';
import type { DeliveryAssignmentDetail } from '../model/types';
import { TeacherAssignmentEditPage } from './TeacherAssignmentEditPage';

vi.mock('@/features/deliveries/api/api', () => ({
  fetchDelivery: vi.fn(),
  fetchDeliveryReleaseOutline: vi.fn(),
}));
vi.mock('@/features/assignments/api/api', () => ({ fetchAssignmentDefaults: vi.fn() }));
vi.mock('../api/api', () => ({
  fetchDeliveryAssignment: vi.fn(),
  updateDeliveryAssignment: vi.fn(),
}));

const categories = ['Knowledge', 'Thinking', 'Application', 'Communication'].map((name) => ({
  name,
  description: null,
}));
const defaults: AssignmentDefaults = {
  rubric: { size: 4, categories },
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

const draft: DeliveryAssignmentDetail = {
  id: 'assignment-1',
  title: 'Design challenge',
  description: null,
  status: 'DRAFT',
  dueAt: '2099-12-20T10:00:00.000Z',
  moduleId: null,
  lessonId: 'lesson-1',
  anchorReleased: true,
  sourceTemplateId: null,
  allowResubmission: false,
  hasRubric: true,
  itemCount: 1,
  submissionCount: 0,
  submittedCount: 0,
  gradedCount: 0,
  publishedAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  rubric: categories,
  items: [
    {
      id: 'item-1',
      position: 1,
      type: 'TEXT',
      prompt: 'Explain',
      config: { maxLength: 500 },
      options: [],
    },
  ],
  contentEditable: true,
};

const listPath = `${PATHS.teacher.assignments}?view=DRAFT`;

function DetailStub() {
  return <p>Back to {(useLocation().state as { from: string }).from}</p>;
}

function renderPage(assignment: DeliveryAssignmentDetail) {
  vi.mocked(fetchDeliveryAssignment).mockResolvedValue(assignment);
  vi.mocked(updateDeliveryAssignment).mockResolvedValue(assignment);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <TestRouter
        initialEntries={[
          {
            pathname: PATHS.teacher.deliveryAssignmentEdit('delivery-1', 'assignment-1'),
            state: { from: listPath },
          },
        ]}
      >
        <Routes>
          <Route
            path="/steamx/teacher/deliveries/:id/assignments/:assignmentId/edit"
            element={<TeacherAssignmentEditPage />}
          />
          <Route path="*" element={<DetailStub />} />
        </Routes>
      </TestRouter>
    </QueryClientProvider>,
  );
  return queryClient;
}

const savedPayload = () => vi.mocked(updateDeliveryAssignment).mock.calls[0][2];

describe('TeacherAssignmentEditPage', () => {
  beforeEach(() => {
    vi.mocked(updateDeliveryAssignment).mockReset();
    vi.mocked(fetchAssignmentDefaults).mockResolvedValue(defaults);
    vi.mocked(fetchDeliveryReleaseOutline).mockResolvedValue({ modules: [] });
    vi.mocked(fetchDelivery).mockResolvedValue({
      id: 'delivery-1',
      status: 'ACTIVE',
      subscriptionActive: true,
      displayName: 'Robotics',
      course: { id: 'course-1', title: 'Robotics', thumbnail: { key: 'robot' } },
      activeStudentCount: 24,
    } as Delivery);
  });

  it('leaves questions and rubric out when only details changed, and keeps the way back', async () => {
    const user = userEvent.setup();
    renderPage(draft);
    await user.type(await screen.findByRole('textbox', { name: /^Title/ }), ' 2');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(`Back to ${listPath}`)).toBeInTheDocument();
    expect(savedPayload()).toEqual({
      title: 'Design challenge 2',
      description: null,
      dueAt: draft.dueAt,
      allowResubmission: false,
    });
  });

  it('keeps typed text when a background reload fails', async () => {
    const user = userEvent.setup();
    const queryClient = renderPage(draft);
    const title = await screen.findByRole('textbox', { name: /^Title/ });
    await user.type(title, ' 2');

    const offline = new ApiError(0, 'Offline');
    vi.mocked(fetchDeliveryAssignment).mockRejectedValue(offline);
    vi.mocked(fetchDelivery).mockRejectedValue(offline);
    vi.mocked(fetchAssignmentDefaults).mockRejectedValue(offline);
    await act(async () => {
      await queryClient.refetchQueries();
      // React Query tells the page about the failure on the next tick.
      await new Promise((resolve) => setTimeout(resolve));
    });

    expect(screen.getByRole('textbox', { name: /^Title/ })).toHaveValue('Design challenge 2');
  });

  it('sends changed questions and a removed rubric', async () => {
    const user = userEvent.setup();
    renderPage(draft);
    await user.type(await screen.findByRole('textbox', { name: 'Question (required)' }), ' why');
    await user.click(screen.getByRole('switch', { name: 'Include rubric' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(updateDeliveryAssignment).toHaveBeenCalled();
    });
    expect(savedPayload()).toMatchObject({
      items: [{ type: 'TEXT', prompt: 'Explain why', config: { maxLength: 500 } }],
      rubric: null,
    });
  });

  it('keeps open work locked and with a due date', async () => {
    const user = userEvent.setup();
    renderPage({ ...draft, status: 'PUBLISHED', contentEditable: false });
    await user.click(await screen.findByLabelText(/^Due date/));
    await user.click(await screen.findByRole('button', { name: 'Clear date' }));
    expect(screen.queryByRole('textbox', { name: 'Question (required)' })).not.toBeInTheDocument();
    expect(screen.getByText(/unpublish this assignment first/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Open assignments need a due date')).toBeInTheDocument();
    expect(updateDeliveryAssignment).not.toHaveBeenCalled();
  });
});
