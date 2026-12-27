import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import { fetchDelivery, fetchDeliveryReleaseOutline } from '@/features/deliveries/api/api';
import {
  deleteDeliveryAssignment,
  fetchDeliveryAssignments,
  fetchDeliveryAssignment,
  publishDeliveryAssignment,
  unpublishDeliveryAssignment,
  updateDeliveryAssignment,
} from '../api/api';
import type { DeliveryAssignmentDetail, DeliveryAssignmentSummary } from '../model/types';
import { TeacherAssignmentsPage } from './TeacherAssignmentsPage';
import { TeacherAssignmentDetailPage } from './TeacherAssignmentDetailPage';

vi.mock('@/features/deliveries/api/api', () => ({
  fetchDelivery: vi.fn(),
  fetchDeliveryReleaseOutline: vi.fn(),
}));
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));
vi.mock('../api/api', () => ({
  fetchDeliveryAssignments: vi.fn(),
  fetchDeliveryAssignment: vi.fn(),
  publishDeliveryAssignment: vi.fn(),
  unpublishDeliveryAssignment: vi.fn(),
  deleteDeliveryAssignment: vi.fn(),
  updateDeliveryAssignment: vi.fn(),
}));

const mockedFetchDelivery = vi.mocked(fetchDelivery);
const mockedFetchReleaseOutline = vi.mocked(fetchDeliveryReleaseOutline);
const mockedFetchAssignments = vi.mocked(fetchDeliveryAssignments);
const mockedFetchAssignment = vi.mocked(fetchDeliveryAssignment);
const mockedPublishAssignment = vi.mocked(publishDeliveryAssignment);
const mockedUnpublishAssignment = vi.mocked(unpublishDeliveryAssignment);
const mockedUpdateAssignment = vi.mocked(updateDeliveryAssignment);
const mockedDeleteAssignment = vi.mocked(deleteDeliveryAssignment);

const delivery = {
  id: 'delivery-1',
  schoolId: 'school-1',
  course: { id: 'course-1', title: 'Robotics' },
  label: 'Grade 5',
  academicYear: '2026-27',
  status: 'ACTIVE',
  displayName: 'Robotics - Grade 5',
  subscriptionActive: true,
  activeTeachers: [] as { id: string; name: string }[],
  activeStudentCount: 24,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
} as const;

const summary: DeliveryAssignmentSummary = {
  id: 'assignment-1',
  title: 'Design challenge',
  status: 'PUBLISHED',
  dueAt: null,
  moduleId: 'module-1',
  lessonId: 'lesson-1',
  anchorReleased: true,
  sourceTemplateId: null,
  allowResubmission: true,
  hasRubric: true,
  itemCount: 3,
  submissionCount: 12,
  submittedCount: 12,
  gradedCount: 8,
  publishedAt: '2026-01-02T00:00:00.000Z',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

const detail: DeliveryAssignmentDetail = {
  ...summary,
  description: 'Build and explain a solution.',
  rubric: null,
  items: [
    {
      id: 'item-2',
      position: 2,
      type: 'TEXT',
      prompt: 'Explain your design.',
      config: { maxLength: 500 },
      options: [],
    },
    {
      id: 'item-1',
      position: 1,
      type: 'SINGLE_CHOICE',
      prompt: 'Choose the best approach.',
      config: null,
      options: [
        { id: 'option-1', position: 1, text: 'Prototype first', isCorrect: true },
        { id: 'option-2', position: 2, text: 'Guess and test', isCorrect: false },
      ],
    },
  ],
  contentEditable: false,
};

function renderAt(path: string, detailRoute = false, state?: { from: string }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={state ? [{ pathname: path, state }] : [path]}>
      <QueryClientProvider client={queryClient}>
        <Routes>
          <Route
            path="/steamx/teacher/deliveries/:id/assignments"
            element={<TeacherAssignmentsPage />}
          />
          {detailRoute && (
            <Route
              path="/steamx/teacher/deliveries/:id/assignments/:assignmentId"
              element={<TeacherAssignmentDetailPage />}
            />
          )}
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.mocked(toast.success).mockReset();
  vi.mocked(toast.error).mockReset();
  mockedFetchDelivery.mockReset();
  mockedFetchDelivery.mockResolvedValue(delivery);
  mockedFetchReleaseOutline.mockReset();
  mockedFetchReleaseOutline.mockResolvedValue({ modules: [] });
  mockedFetchAssignments.mockReset();
  mockedFetchAssignments.mockResolvedValue({ items: [summary], page: 1, limit: 20, total: 1 });
  mockedFetchAssignment.mockReset();
  mockedFetchAssignment.mockResolvedValue(detail);
  mockedPublishAssignment.mockReset();
  mockedPublishAssignment.mockResolvedValue(detail);
  mockedUnpublishAssignment.mockReset();
  mockedUnpublishAssignment.mockResolvedValue(detail);
  mockedUpdateAssignment.mockReset();
  mockedUpdateAssignment.mockResolvedValue(detail);
  mockedDeleteAssignment.mockReset();
  mockedDeleteAssignment.mockResolvedValue(null);
});

describe('TeacherAssignmentsPage', () => {
  it('renders metadata and missing due date, with a dedicated detail link', async () => {
    renderAt(PATHS.teacher.deliveryAssignments(delivery.id));
    expect(await screen.findByText('Design challenge')).toBeInTheDocument();
    expect(screen.getByText('No due date')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Grade 4 for/ })).toHaveAttribute(
      'href',
      `${PATHS.teacher.deliveryAssignmentSubmissions(delivery.id, summary.id)}?state=SUBMITTED`,
    );
    expect(screen.getByRole('link', { name: 'Design challenge' })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryAssignment(delivery.id, summary.id),
    );
  });

  it('filters server-side and resets pagination, preserving status on pagination', async () => {
    const user = userEvent.setup();
    mockedFetchAssignments.mockResolvedValue({
      items: [summary],
      page: 1,
      limit: 20,
      total: 21,
    });
    renderAt(PATHS.teacher.deliveryAssignments(delivery.id));
    await screen.findByText('Design challenge');

    await user.click(screen.getByRole('button', { name: 'Open' }));
    await waitFor(() => {
      expect(mockedFetchAssignments).toHaveBeenLastCalledWith(delivery.id, {
        page: 1,
        limit: 20,
        q: '',
        sort: 'updated',
        status: 'PUBLISHED',
      });
    });
    mockedFetchAssignments.mockResolvedValue({ items: [summary], page: 2, limit: 20, total: 21 });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(mockedFetchAssignments).toHaveBeenLastCalledWith(delivery.id, {
        page: 2,
        limit: 20,
        q: '',
        sort: 'updated',
        status: 'PUBLISHED',
      });
    });
  });

  it('shows loading, empty, filtered-empty, error and retry states', async () => {
    mockedFetchAssignments.mockReturnValueOnce(
      new Promise(() => {
        // Keep this query pending for the loading-state assertion.
      }),
    );
    const pending = renderAt(PATHS.teacher.deliveryAssignments(delivery.id));
    expect(screen.getByRole('status', { name: 'Loading assignments' })).toBeInTheDocument();
    pending.unmount();

    mockedFetchAssignments.mockResolvedValueOnce({ items: [], page: 1, limit: 20, total: 0 });
    renderAt(PATHS.teacher.deliveryAssignments(delivery.id));
    expect(await screen.findByText('No assignments yet')).toBeInTheDocument();
  });

  it('explains a blocked delivery once and disables the actions', async () => {
    mockedFetchDelivery.mockResolvedValue({ ...delivery, subscriptionActive: false });
    renderAt(PATHS.teacher.deliveryAssignments(delivery.id));

    expect(await screen.findByRole('button', { name: 'Edit' })).toBeDisabled();
    expect(screen.getByRole('link', { name: 'View submissions' })).toBeInTheDocument();
    expect(screen.getAllByText(/no current subscription for this course/)).toHaveLength(1);
    expect(screen.queryByText(/changes are disabled/)).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('navigation', { name: 'Delivery sections' })).getByRole('link', {
        name: 'Assignments',
      }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('says when students cannot see open work, and names the linked lesson', async () => {
    mockedFetchAssignments.mockResolvedValue({
      items: [{ ...summary, anchorReleased: false }],
      page: 1,
      limit: 20,
      total: 1,
    });
    renderAt(PATHS.teacher.deliveryAssignments(delivery.id));
    expect(await screen.findByText(/Not visible yet: lesson not released/)).toBeInTheDocument();
    expect(screen.queryByText('Visible to students')).not.toBeInTheDocument();
    // Archived lessons are missing from the outline.
    expect(screen.getByText('A lesson')).toBeInTheDocument();
  });

  it('offers retry after a list error', async () => {
    const user = userEvent.setup();
    mockedFetchAssignments
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({ items: [summary], page: 1, limit: 20, total: 1 });
    renderAt(PATHS.teacher.deliveryAssignments(delivery.id));
    await user.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Design challenge')).toBeInTheDocument();
  });

  it('shows not found without retry for a missing delivery', async () => {
    mockedFetchDelivery.mockRejectedValueOnce(new ApiError(404, 'Not found'));
    mockedFetchAssignments.mockRejectedValueOnce(new ApiError(404, 'Not found'));
    renderAt(PATHS.teacher.deliveryAssignments(delivery.id));

    expect(await screen.findByText('Delivery not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('distinguishes filtered-empty results', async () => {
    const user = userEvent.setup();
    mockedFetchAssignments.mockResolvedValue({ items: [], page: 1, limit: 20, total: 0 });
    renderAt(PATHS.teacher.deliveryAssignments(delivery.id));
    await screen.findByText('No assignments yet');
    await user.click(screen.getByRole('button', { name: 'Draft' }));
    expect(await screen.findByText('No assignments match your filters')).toBeInTheDocument();
  });
});

describe('TeacherAssignmentDetailPage', () => {
  it('renders ordered items and dedicated lifecycle controls', async () => {
    renderAt(PATHS.teacher.deliveryAssignment(delivery.id, summary.id), true);
    expect(await screen.findByText('1. Choose the best approach.')).toBeInTheDocument();
    const items = screen.getAllByRole('article');
    expect(items[0]).toHaveTextContent('1. Choose the best approach.');
    expect(screen.getByText('Correct answer').closest('li')).toHaveTextContent('Prototype first');
    expect(screen.getByRole('button', { name: /^More actions/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
  });

  it.each([
    [{ submissionCount: 1 }, /after a student has submitted/],
    [{ submissionCount: 0 }, /unpublish this assignment first/],
    [{ submissionCount: 0, sourceTemplateId: 'template-1' }, /copied from a template/],
  ])('gives the reason why content is locked: %o', async (change, reason) => {
    mockedFetchAssignment.mockResolvedValue({ ...detail, ...change });
    renderAt(PATHS.teacher.deliveryAssignment(delivery.id, summary.id), true);
    expect(await screen.findByText(reason)).toBeInTheDocument();
  });

  it('shows back navigation and handles 404 and forbidden detail states', async () => {
    mockedFetchAssignment.mockRejectedValueOnce(new ApiError(404, 'Not found'));
    const notFound = renderAt(PATHS.teacher.deliveryAssignment(delivery.id, summary.id), true);
    expect(await screen.findByText('Assignment not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Assignments' })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryAssignments(delivery.id),
    );
    notFound.unmount();

    mockedFetchAssignment.mockRejectedValueOnce(new ApiError(403, 'Forbidden'));
    renderAt(PATHS.teacher.deliveryAssignment(delivery.id, summary.id), true);
    expect(await screen.findByText("You don't have access to this.")).toBeInTheDocument();
  });

  it('back navigation returns to the global assignments workspace', async () => {
    renderAt(PATHS.teacher.deliveryAssignment(delivery.id, summary.id), true, {
      from: PATHS.teacher.assignments,
    });

    expect(await screen.findAllByText('Build and explain a solution.')).not.toHaveLength(0);
    expect(screen.getByRole('link', { name: 'Assignments' })).toHaveAttribute(
      'href',
      PATHS.teacher.assignments,
    );
  });

  const draft = {
    ...detail,
    status: 'DRAFT' as const,
    dueAt: '2099-12-20T10:00:00.000Z',
    submissionCount: 0,
    submittedCount: 0,
    gradedCount: 0,
  };
  const detailPath = PATHS.teacher.deliveryAssignment(delivery.id, summary.id);

  async function openMenuAction(user: ReturnType<typeof userEvent.setup>, name: string) {
    await user.click(await screen.findByRole('button', { name: /^More actions/ }));
    await user.click(await screen.findByRole('menuitem', { name }));
    return screen.getByRole('dialog');
  }

  it('asks for a missing due date and saves it before publishing', async () => {
    const user = userEvent.setup();
    mockedFetchAssignment.mockResolvedValue({ ...draft, dueAt: null });
    renderAt(detailPath, true);

    await user.click(await screen.findByRole('button', { name: 'Publish' }));
    const dialog = screen.getByRole('dialog');
    const publish = within(dialog).getByRole('button', { name: 'Publish' });
    expect(within(dialog).getByText('24 students will see this now.')).toBeInTheDocument();
    expect(publish).toBeDisabled();
    await user.type(within(dialog).getByLabelText(/^Due date/), '2099-12-24T10:00');
    await user.click(publish);

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Design challenge published');
    });
    expect(mockedUpdateAssignment).toHaveBeenCalledWith(delivery.id, summary.id, {
      dueAt: new Date('2099-12-24T10:00').toISOString(),
    });
    expect(mockedUpdateAssignment.mock.invocationCallOrder[0]).toBeLessThan(
      mockedPublishAssignment.mock.invocationCallOrder[0],
    );
  });

  it('publishes without touching a due date that is already set', async () => {
    const user = userEvent.setup();
    mockedFetchAssignment.mockResolvedValue({ ...draft, anchorReleased: false });
    renderAt(detailPath, true);
    await user.click(await screen.findByRole('button', { name: 'Publish' }));
    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText(/won't see this until its lesson is released/),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Publish' }));
    await waitFor(() => {
      expect(mockedPublishAssignment).toHaveBeenCalledWith(delivery.id, summary.id);
    });
    expect(mockedUpdateAssignment).not.toHaveBeenCalled();
  });

  it('sends an empty draft to Edit instead of publishing it', async () => {
    const user = userEvent.setup();
    mockedFetchAssignment.mockResolvedValue({ ...draft, itemCount: 0, items: [] });
    renderAt(detailPath, true);
    await user.click(await screen.findByRole('button', { name: 'Publish' }));
    expect(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Add questions' }),
    ).toBeInTheDocument();
    expect(mockedPublishAssignment).not.toHaveBeenCalled();
  });

  it('shows why publishing failed', async () => {
    const user = userEvent.setup();
    mockedFetchAssignment.mockResolvedValue(draft);
    mockedPublishAssignment.mockRejectedValueOnce(
      new ApiError(409, 'Conflict', { code: 'ASSIGNMENT_BLUEPRINT_INVALID' }),
    );
    renderAt(detailPath, true);
    await user.click(await screen.findByRole('button', { name: 'Publish' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Publish' }));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        "Design challenge was not published. This assignment isn't finished. Complete every question first.",
        expect.anything(),
      );
    });
  });

  it('warns about hidden grades before unpublishing', async () => {
    const user = userEvent.setup();
    renderAt(detailPath, true);
    const dialog = await openMenuAction(user, 'Unpublish');
    expect(within(dialog).getByText(/their grade for it/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Unpublish' }));
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Design challenge hidden');
    });
    expect(mockedUnpublishAssignment).toHaveBeenCalledWith(delivery.id, summary.id);
  });

  it('deletes unused work and returns to the list', async () => {
    const user = userEvent.setup();
    mockedFetchAssignment.mockResolvedValue(draft);
    mockedFetchAssignments.mockResolvedValue({ items: [], page: 1, limit: 20, total: 0 });
    renderAt(detailPath, true);
    const dialog = await openMenuAction(user, 'Delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('No assignments yet')).toBeInTheDocument();
    expect(mockedDeleteAssignment).toHaveBeenCalledWith(delivery.id, summary.id);
    expect(toast.success).toHaveBeenCalledWith('Design challenge deleted');
  });

  it('does not offer to delete work with submissions', async () => {
    const user = userEvent.setup();
    renderAt(detailPath, true);
    await user.click(await screen.findByRole('button', { name: /^More actions/ }));
    expect(await screen.findByRole('menuitem', { name: 'Unpublish' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('handles missing route parameters', async () => {
    render(
      <MemoryRouter initialEntries={['/steamx/teacher/deliveries//assignments']}>
        <QueryClientProvider
          client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <TeacherAssignmentDetailPage />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Assignment not found.')).toBeInTheDocument();
  });
});
