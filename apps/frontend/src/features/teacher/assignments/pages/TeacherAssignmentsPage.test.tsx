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
}));

const mockedFetchDelivery = vi.mocked(fetchDelivery);
const mockedFetchReleaseOutline = vi.mocked(fetchDeliveryReleaseOutline);
const mockedFetchAssignments = vi.mocked(fetchDeliveryAssignments);
const mockedFetchAssignment = vi.mocked(fetchDeliveryAssignment);
const mockedPublishAssignment = vi.mocked(publishDeliveryAssignment);
const mockedUnpublishAssignment = vi.mocked(unpublishDeliveryAssignment);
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
  allowResubmission: true,
  hasRubric: true,
  itemCount: 3,
  submissionCount: 12,
  gradedCount: 8,
  publishedAt: '2026-01-02T00:00:00.000Z',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

const detail: DeliveryAssignmentDetail = {
  ...summary,
  description: 'Build and explain a solution.',
  rubric: [{ name: 'Understanding', description: 'Shows clear understanding.' }],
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
        { id: 'option-2', position: 2, text: 'Guess and test' },
      ],
    },
  ],
  contentEditable: true,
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
  mockedDeleteAssignment.mockReset();
  mockedDeleteAssignment.mockResolvedValue(null);
});

describe('TeacherAssignmentsPage', () => {
  it('renders metadata and missing due date, with a dedicated detail link', async () => {
    renderAt(PATHS.teacher.deliveryAssignments(delivery.id));
    expect(await screen.findByText('Design challenge')).toBeInTheDocument();
    expect(screen.getByText('No due date')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Grade submissions' })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryAssignmentSubmissions(delivery.id, summary.id),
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
        status: 'PUBLISHED',
      });
    });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(mockedFetchAssignments).toHaveBeenLastCalledWith(delivery.id, {
        page: 2,
        limit: 20,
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
    expect(await screen.findByText('No assignments for this class yet')).toBeInTheDocument();
  });

  it('explains a blocked delivery once and disables the actions', async () => {
    mockedFetchDelivery.mockResolvedValue({ ...delivery, subscriptionActive: false });
    renderAt(PATHS.teacher.deliveryAssignments(delivery.id));

    expect(await screen.findByRole('button', { name: 'Unpublish' })).toBeDisabled();
    expect(screen.getAllByText(/no current subscription for this course/)).toHaveLength(1);
    expect(screen.queryByText(/changes are disabled/)).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('navigation', { name: 'Delivery sections' })).getByRole('link', {
        name: 'Assignments',
      }),
    ).toHaveAttribute('aria-current', 'page');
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
    await screen.findByText('No assignments for this class yet');
    await user.click(screen.getByRole('button', { name: 'Draft' }));
    expect(await screen.findByText('No assignments match this status.')).toBeInTheDocument();
  });
});

describe('TeacherAssignmentDetailPage', () => {
  it('renders ordered items and dedicated lifecycle controls', async () => {
    renderAt(PATHS.teacher.deliveryAssignment(delivery.id, summary.id), true);
    expect(await screen.findByText('Choose the best approach.')).toBeInTheDocument();
    const items = screen.getAllByRole('article');
    expect(items[0]).toHaveTextContent('Choose the best approach.');
    expect(screen.getByText('Correct answer').closest('li')).toHaveTextContent('Prototype first');
    expect(screen.getByRole('button', { name: 'Unpublish' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
  });

  it('explains assignment structure locks as an informational notice', async () => {
    mockedFetchAssignment.mockResolvedValue({ ...detail, contentEditable: false });
    renderAt(PATHS.teacher.deliveryAssignment(delivery.id, summary.id), true);

    await screen.findByText(/This assignment’s structure is locked/);
    const notice = screen.getByRole('status');
    expect(notice).toHaveTextContent(
      'This assignment’s structure is locked after publication or a submission to protect student work.',
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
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

  it('requires publish confirmation and shows missing due-date conflicts', async () => {
    const user = userEvent.setup();
    const draftDetail = {
      ...detail,
      status: 'DRAFT' as const,
      dueAt: null,
      submissionCount: 0,
    };
    mockedFetchAssignment.mockResolvedValue(draftDetail);
    mockedPublishAssignment.mockRejectedValueOnce(
      new ApiError(409, 'Conflict', { code: 'ASSIGNMENT_DUE_DATE_REQUIRED' }),
    );
    renderAt(PATHS.teacher.deliveryAssignment(delivery.id, summary.id), true);

    await user.click(await screen.findByRole('button', { name: 'Publish' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Publish assignment?')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Publish' }));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'A due date is required before publishing this assignment.',
        { id: 'assignment-publish-failed', duration: 6000 },
      );
    });
  });

  it('confirms unpublish and updates through the lifecycle mutation', async () => {
    const user = userEvent.setup();
    mockedUnpublishAssignment.mockResolvedValue({ ...detail, status: 'UNPUBLISHED' });
    renderAt(PATHS.teacher.deliveryAssignment(delivery.id, summary.id), true);

    await user.click(await screen.findByRole('button', { name: 'Unpublish' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Unpublish' }));
    expect(toast.success).toHaveBeenCalledWith('Assignment unpublished successfully.', {
      duration: 5000,
    });
    expect(mockedUnpublishAssignment).toHaveBeenCalledWith(delivery.id, summary.id);
  });

  it('publishes successfully and refreshes the assignment detail query', async () => {
    const user = userEvent.setup();
    const draftDetail = {
      ...detail,
      status: 'DRAFT' as const,
      dueAt: '2026-12-20T10:00:00.000Z',
    };
    mockedFetchAssignment.mockResolvedValue(draftDetail);
    mockedPublishAssignment.mockResolvedValue({ ...draftDetail, status: 'PUBLISHED' });
    renderAt(PATHS.teacher.deliveryAssignment(delivery.id, summary.id), true);

    await user.click(await screen.findByRole('button', { name: 'Publish' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Publish' }));
    expect(toast.success).toHaveBeenCalledWith('Assignment published successfully.', {
      duration: 5000,
    });
    await waitFor(() => {
      expect(mockedFetchAssignment.mock.calls.length).toBeGreaterThanOrEqual(2);
    });
  });

  it('deletes only an assignment with no submissions and navigates back', async () => {
    const user = userEvent.setup();
    mockedFetchAssignment.mockResolvedValue({ ...detail, submissionCount: 0 });
    mockedFetchAssignments.mockResolvedValue({ items: [], page: 1, limit: 20, total: 0 });
    renderAt(PATHS.teacher.deliveryAssignment(delivery.id, summary.id), true);

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Delete "Design challenge"/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(mockedDeleteAssignment).toHaveBeenCalledWith(delivery.id, summary.id);
    });
    expect(toast.success).toHaveBeenCalledWith('Assignment deleted successfully.', {
      duration: 5000,
    });
    expect(await screen.findByText('No assignments for this class yet')).toBeInTheDocument();
  });

  it('blocks delete eligibility for assignments with submissions', async () => {
    renderAt(PATHS.teacher.deliveryAssignment(delivery.id, summary.id), true);
    await screen.findByText('Choose the best approach.');
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('shows submission-lock and concurrent delete conflicts', async () => {
    const user = userEvent.setup();
    mockedFetchAssignment.mockResolvedValue({ ...detail, submissionCount: 0 });
    mockedDeleteAssignment.mockRejectedValueOnce(
      new ApiError(409, 'Conflict', { code: 'ASSIGNMENT_HAS_SUBMISSIONS' }),
    );
    const submissionLock = renderAt(
      PATHS.teacher.deliveryAssignment(delivery.id, summary.id),
      true,
    );
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(toast.error).toHaveBeenCalledWith('Assignments with submissions cannot be deleted.', {
      id: 'assignment-delete-failed',
      duration: 6000,
    });
    submissionLock.unmount();

    mockedDeleteAssignment.mockRejectedValueOnce(
      new ApiError(409, 'Conflict', { code: 'CONFLICT' }),
    );
    renderAt(PATHS.teacher.deliveryAssignment(delivery.id, summary.id), true);
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(toast.error).toHaveBeenCalledWith(
      'The assignment changed concurrently. Refresh and try again.',
      { id: 'assignment-delete-failed', duration: 6000 },
    );
  });

  it.each([
    [
      'ASSIGNMENT_BLUEPRINT_INVALID',
      "This assignment isn't finished. Complete every question first.",
    ],
    [
      'ASSIGNMENT_LESSON_NOT_STUDENT_FACING',
      'This assignment is attached to a teacher-only lesson.',
    ],
    ['DELIVERY_NOT_ACTIVE', 'This delivery is inactive and cannot change assignment status.'],
    ['SUBSCRIPTION_EXPIRED', 'This delivery subscription is expired.'],
  ])('shows readable publish conflict %s', async (code, message) => {
    const user = userEvent.setup();
    mockedFetchAssignment.mockResolvedValue({
      ...detail,
      status: 'UNPUBLISHED',
      submissionCount: 0,
    });
    mockedPublishAssignment.mockRejectedValueOnce(new ApiError(409, 'Conflict', { code }));
    renderAt(PATHS.teacher.deliveryAssignment(delivery.id, summary.id), true);

    await user.click(await screen.findByRole('button', { name: 'Publish' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Publish' }));
    expect(toast.error).toHaveBeenCalledWith(message, {
      id: 'assignment-publish-failed',
      duration: 6000,
    });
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
