import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import { fetchDelivery, fetchDeliveryReleaseOutline } from '@/features/deliveries/api/api';
import { fetchDeliveryAssignments, fetchDeliveryAssignment } from '../api/api';
import type { DeliveryAssignmentDetail, DeliveryAssignmentSummary } from '../model/types';
import { TeacherAssignmentsPage } from './TeacherAssignmentsPage';
import { TeacherAssignmentDetailPage } from './TeacherAssignmentDetailPage';

vi.mock('@/features/deliveries/api/api', () => ({
  fetchDelivery: vi.fn(),
  fetchDeliveryReleaseOutline: vi.fn(),
}));
vi.mock('../api/api', () => ({
  fetchDeliveryAssignments: vi.fn(),
  fetchDeliveryAssignment: vi.fn(),
}));

const mockedFetchDelivery = vi.mocked(fetchDelivery);
const mockedFetchReleaseOutline = vi.mocked(fetchDeliveryReleaseOutline);
const mockedFetchAssignments = vi.mocked(fetchDeliveryAssignments);
const mockedFetchAssignment = vi.mocked(fetchDeliveryAssignment);

const delivery = {
  id: 'delivery-1',
  schoolId: 'school-1',
  course: { id: 'course-1', title: 'Robotics' },
  label: 'Grade 5',
  academicYear: '2026-27',
  status: 'ACTIVE',
  displayName: 'Robotics - Grade 5',
  subscriptionActive: true,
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
        { id: 'option-1', position: 1, text: 'Prototype first' },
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
  mockedFetchDelivery.mockReset();
  mockedFetchDelivery.mockResolvedValue(delivery);
  mockedFetchReleaseOutline.mockReset();
  mockedFetchReleaseOutline.mockResolvedValue({ modules: [] });
  mockedFetchAssignments.mockReset();
  mockedFetchAssignments.mockResolvedValue({ items: [summary], page: 1, limit: 20, total: 1 });
  mockedFetchAssignment.mockReset();
  mockedFetchAssignment.mockResolvedValue(detail);
});

describe('TeacherAssignmentsPage', () => {
  it('renders metadata and missing due date, with a dedicated detail link', async () => {
    renderAt(PATHS.teacher.deliveryAssignments(delivery.id));
    expect(await screen.findByText('Design challenge')).toBeInTheDocument();
    expect(screen.getByText('No due date')).toBeInTheDocument();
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

  it('offers retry after a list error', async () => {
    const user = userEvent.setup();
    mockedFetchAssignments
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({ items: [summary], page: 1, limit: 20, total: 1 });
    renderAt(PATHS.teacher.deliveryAssignments(delivery.id));
    await screen.findByText("We couldn't load assignments. Please try again.");
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Design challenge')).toBeInTheDocument();
  });

  it('shows not found without retry for a missing delivery', async () => {
    mockedFetchDelivery.mockRejectedValueOnce(new ApiError(404, 'Not found'));
    mockedFetchAssignments.mockRejectedValueOnce(new ApiError(404, 'Not found'));
    renderAt(PATHS.teacher.deliveryAssignments(delivery.id));

    expect(await screen.findByText('Delivery not found.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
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
  it('renders ordered items and no lifecycle controls', async () => {
    renderAt(PATHS.teacher.deliveryAssignment(delivery.id, summary.id), true);
    expect(await screen.findByText('Choose the best approach.')).toBeInTheDocument();
    const items = screen.getAllByRole('article');
    expect(items[0]).toHaveTextContent('Choose the best approach.');
    expect(
      screen.queryByRole('button', { name: /publish|edit|delete|save/i }),
    ).not.toBeInTheDocument();
  });

  it('shows back navigation and handles 404 and forbidden detail states', async () => {
    mockedFetchAssignment.mockRejectedValueOnce(new ApiError(404, 'Not found'));
    const notFound = renderAt(PATHS.teacher.deliveryAssignment(delivery.id, summary.id), true);
    expect(await screen.findByText('Assignment not found.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Assignments' })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryAssignments(delivery.id),
    );
    notFound.unmount();

    mockedFetchAssignment.mockRejectedValueOnce(new ApiError(403, 'Forbidden'));
    renderAt(PATHS.teacher.deliveryAssignment(delivery.id, summary.id), true);
    expect(
      await screen.findByText("You don't have access to this assignment."),
    ).toBeInTheDocument();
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
