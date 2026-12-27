import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { useSession } from '@/features/auth/queries';
import { PATHS } from '@/lib/paths';
import {
  fetchTeacherDashboardAssignments,
  fetchTeacherDashboardDeliveries,
  fetchTeacherDashboardStudentsAttention,
  fetchTeacherDashboardToGrade,
} from '../api/api';
import type {
  TeacherAssignmentsResponse,
  TeacherDashboardDelivery,
  TeacherStudentsAttentionResponse,
  TeacherToGradeResponse,
} from '../model/types';
import { TeacherDashboardPage } from './TeacherDashboardPage';

vi.mock('../api/api', () => ({
  fetchTeacherDashboardAssignments: vi.fn(),
  fetchTeacherDashboardDeliveries: vi.fn(),
  fetchTeacherDashboardStudentsAttention: vi.fn(),
  fetchTeacherDashboardToGrade: vi.fn(),
}));
vi.mock('@/features/auth/queries', () => ({ useSession: vi.fn() }));

const delivery: TeacherDashboardDelivery = {
  deliveryId: 'delivery-1',
  label: 'Grade 7',
  academicYear: '2026-27',
  courseId: 'course-1',
  courseTitle: 'Electronics Lab',
  schoolId: 'school-1',
  schoolName: 'North School',
  enrolledStudents: 12,
  averageProgressPercent: 86,
  ungradedSubmissions: 3,
  releasedLessons: 2,
  totalLessons: 4,
  releaseNudge: 'RUNNING_OUT',
  subscriptionActive: true,
  subscriptionEndsOn: '2026-12-29',
};

const toGrade: TeacherToGradeResponse = {
  total: 3,
  items: [
    {
      submissionId: 'submission-1',
      assignmentId: 'assignment-1',
      assignmentTitle: 'Label the robot',
      deliveryId: 'delivery-1',
      deliveryLabel: 'Grade 7',
      courseTitle: 'Electronics Lab',
      studentId: 'student-1',
      studentName: 'Aarav Mehta',
      submittedAt: '2026-12-17T10:00:00.000Z',
      isLate: true,
    },
  ],
};

const assignments: TeacherAssignmentsResponse = {
  dueSoon: {
    total: 12,
    items: [
      {
        assignmentId: 'due-assignment',
        title: 'Build a circuit',
        deliveryId: 'delivery-1',
        deliveryLabel: 'Grade 7',
        courseTitle: 'Electronics Lab',
        dueAt: '2026-12-23T12:00:00.000Z',
        submittedCount: 7,
        enrolledCount: 12,
      },
    ],
  },
  overdue: { total: 0, items: [] },
  drafts: {
    total: 1,
    items: [
      {
        assignmentId: 'draft-assignment',
        title: 'Circuit notes',
        deliveryId: 'delivery-1',
        deliveryLabel: 'Grade 7',
        courseTitle: 'Electronics Lab',
        createdAt: '2026-12-16T12:00:00.000Z',
      },
    ],
  },
};

const attention: TeacherStudentsAttentionResponse = {
  total: 15,
  items: [
    {
      studentId: 'student-2',
      studentName: 'Diya Sharma',
      deliveryId: 'delivery-1',
      deliveryLabel: 'Grade 7',
      courseTitle: 'Electronics Lab',
      reason: 'OVERDUE_NOT_SUBMITTED',
      lastActivityAt: null,
      overdueCount: 2,
    },
    {
      studentId: 'student-3',
      studentName: 'Nikhil Das',
      deliveryId: 'delivery-1',
      deliveryLabel: 'Grade 7',
      courseTitle: 'Electronics Lab',
      reason: 'INACTIVE',
      lastActivityAt: '2026-12-10T10:00:00.000Z',
      overdueCount: null,
    },
  ],
};

let queryClient: QueryClient;

function renderDashboard() {
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <TeacherDashboardPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function resolveDashboardData() {
  vi.mocked(fetchTeacherDashboardDeliveries).mockResolvedValue([delivery]);
  vi.mocked(fetchTeacherDashboardToGrade).mockResolvedValue(toGrade);
  vi.mocked(fetchTeacherDashboardAssignments).mockResolvedValue(assignments);
  vi.mocked(fetchTeacherDashboardStudentsAttention).mockResolvedValue(attention);
}

describe('TeacherDashboardPage', () => {
  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    vi.mocked(useSession).mockReturnValue({
      id: 'teacher-1',
      steamxId: 'SX-1',
      name: 'Jordan Lee',
      roleKey: 'teacher',
      userType: 'TEACHER',
      schoolId: 'school-1',
      mustChangePassword: false,
    });
    vi.mocked(fetchTeacherDashboardDeliveries).mockReset();
    vi.mocked(fetchTeacherDashboardToGrade).mockReset();
    vi.mocked(fetchTeacherDashboardAssignments).mockReset();
    vi.mocked(fetchTeacherDashboardStudentsAttention).mockReset();
  });

  afterEach(() => {
    queryClient.clear();
  });

  it('uses the authenticated teacher name and shows independently loading resources', () => {
    let finishLoading: (deliveries: TeacherDashboardDelivery[]) => void = () => {
      throw new Error('The pending delivery query has not started.');
    };
    vi.mocked(fetchTeacherDashboardDeliveries).mockReturnValue(
      new Promise<TeacherDashboardDelivery[]>((resolve) => {
        finishLoading = resolve;
      }),
    );
    vi.mocked(fetchTeacherDashboardToGrade).mockResolvedValue(toGrade);
    vi.mocked(fetchTeacherDashboardAssignments).mockResolvedValue(assignments);
    vi.mocked(fetchTeacherDashboardStudentsAttention).mockResolvedValue(attention);

    renderDashboard();

    expect(screen.getByRole('heading', { name: /Jordan Lee/ })).toBeInTheDocument();
    expect(screen.queryByText(/Khushi/)).not.toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading deliveries' })).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Active deliveries: Not available. My deliveries' }),
    ).toBeInTheDocument();
    finishLoading([delivery]);
  });

  it('maps supported values, preserves API totals, and links rows to existing teacher pages', async () => {
    const user = userEvent.setup();
    resolveDashboardData();
    renderDashboard();

    expect(
      await screen.findByRole('link', { name: 'Active deliveries: 1. My deliveries' }),
    ).toHaveAttribute('href', PATHS.teacher.deliveries);
    expect(
      screen.getByRole('link', { name: 'Active enrollments: 12. My deliveries' }),
    ).toHaveAttribute('href', PATHS.teacher.deliveries);
    expect(
      screen.getByRole('link', { name: 'Submissions to grade: 3. Assignments' }),
    ).toHaveAttribute('href', PATHS.teacher.assignments);
    expect(
      screen.getByRole('link', { name: 'Students needing attention: 15. See the list' }),
    ).toHaveAttribute('href', '#teacher-dashboard-attention-title');

    expect(screen.getByText('Average lesson progress')).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: 'Average lesson progress for Electronics Lab' }),
    ).toHaveAttribute('aria-valuenow', '86');
    expect(screen.getByText(/Subscription ending soon/)).toBeInTheDocument();
    expect(screen.getByText(/Most released lesson work is complete/)).toBeInTheDocument();
    expect(screen.getByText('Showing 1 of 3 submissions')).toBeInTheDocument();
    expect(screen.getByText('Showing 2 of 15 students')).toBeInTheDocument();
    expect(screen.getByText(/Last activity/)).toBeInTheDocument();

    const submission = screen.getByRole('link', { name: /Aarav Mehta.*Label the robot/ });
    expect(submission).toHaveAttribute(
      'href',
      PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'),
    );
    expect(screen.getByRole('link', { name: /Start grading/ })).toHaveAttribute(
      'href',
      PATHS.teacher.teacherSubmissionDetail('delivery-1', 'assignment-1', 'submission-1'),
    );
    expect(screen.getByRole('link', { name: /Review assignments/ })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryAssignments('delivery-1'),
    );
    expect(screen.getByText('Late')).toBeInTheDocument();

    const dueSoon = screen.getByRole('tab', { name: 'Due soon: 12 assignments' });
    const assignmentLink = screen.getByRole('link', { name: /Build a circuit/ });
    expect(assignmentLink).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryAssignment('delivery-1', 'due-assignment'),
    );
    expect(screen.getByText('7 of 12 submitted')).toBeInTheDocument();

    await user.click(dueSoon);
    await user.keyboard('{ArrowRight}');
    const overdue = screen.getByRole('tab', { name: 'Overdue: 0 assignments' });
    expect(overdue).toHaveFocus();
    expect(overdue).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('No overdue assignments')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Drafts: 1 assignment' }));
    expect(screen.getByRole('link', { name: /Circuit notes/ })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryAssignment('delivery-1', 'draft-assignment'),
    );
  });

  it('marks an active delivery that has no current subscription', async () => {
    resolveDashboardData();
    vi.mocked(fetchTeacherDashboardDeliveries).mockResolvedValue([
      { ...delivery, subscriptionActive: false, subscriptionEndsOn: null },
    ]);
    renderDashboard();

    expect(await screen.findByText('No current subscription')).toBeInTheDocument();
  });

  it('describes zero ungraded work without claiming every submission was graded', async () => {
    resolveDashboardData();
    vi.mocked(fetchTeacherDashboardDeliveries).mockResolvedValue([
      { ...delivery, ungradedSubmissions: 0 },
    ]);
    vi.mocked(fetchTeacherDashboardToGrade).mockResolvedValue({ total: 0, items: [] });

    renderDashboard();

    expect(await screen.findByText('No submissions awaiting grading')).toBeInTheDocument();
    expect(screen.getByText('No ungraded work reported')).toBeInTheDocument();
    expect(screen.queryByText('All submissions graded')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /View delivery/ })).toHaveAttribute(
      'href',
      PATHS.teacher.delivery(delivery.deliveryId),
    );
  });

  it('shows a real zero and all-clear states for empty dashboard responses', async () => {
    vi.mocked(fetchTeacherDashboardDeliveries).mockResolvedValue([]);
    vi.mocked(fetchTeacherDashboardToGrade).mockResolvedValue({ total: 0, items: [] });
    vi.mocked(fetchTeacherDashboardAssignments).mockResolvedValue({
      dueSoon: { total: 0, items: [] },
      overdue: { total: 0, items: [] },
      drafts: { total: 0, items: [] },
    });
    vi.mocked(fetchTeacherDashboardStudentsAttention).mockResolvedValue({ total: 0, items: [] });

    renderDashboard();

    expect(
      await screen.findByRole('link', { name: 'Active deliveries: 0. My deliveries' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Active enrollments: 0. My deliveries' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Submissions to grade: 0. Assignments' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Students needing attention: 0. See the list' }),
    ).toBeInTheDocument();
    expect(screen.getByText('No active deliveries yet')).toBeInTheDocument();
    expect(screen.getByText('Nothing to grade')).toBeInTheDocument();
    expect(screen.getByText('No students currently need attention')).toBeInTheDocument();
    expect(screen.queryByText('Aarav Mehta')).not.toBeInTheDocument();
  });

  it('offers retry for a temporary failure without hiding other panels', async () => {
    const user = userEvent.setup();
    resolveDashboardData();
    vi.mocked(fetchTeacherDashboardAssignments)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(assignments);

    renderDashboard();

    expect(await screen.findByText(/We couldn't load assignments/)).toBeInTheDocument();
    expect(screen.getByText('Aarav Mehta')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByRole('tab', { name: 'Due soon: 12 assignments' }),
    ).toBeInTheDocument();
    expect(fetchTeacherDashboardAssignments).toHaveBeenCalledTimes(2);
  });

  it('offers sign-in for expired sessions and does not retry forbidden data', async () => {
    resolveDashboardData();
    vi.mocked(fetchTeacherDashboardToGrade).mockRejectedValue(
      new ApiError(401, 'Unauthorized', { code: 'UNAUTHORIZED' }),
    );
    vi.mocked(fetchTeacherDashboardStudentsAttention).mockRejectedValue(
      new ApiError(403, 'Forbidden', { code: 'FORBIDDEN' }),
    );

    renderDashboard();

    const signIn = await screen.findByRole('link', { name: 'Sign in' });
    expect(signIn).toHaveAttribute('href', PATHS.login);
    const attentionPanel = screen.getByRole('region', { name: 'Students needing attention' });
    expect(within(attentionPanel).getByText(/don't have access/)).toBeInTheDocument();
    expect(within(attentionPanel).queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('does not claim an empty list when the API reports a total but returns no items', async () => {
    resolveDashboardData();
    vi.mocked(fetchTeacherDashboardToGrade).mockResolvedValue({ total: 4, items: [] });

    renderDashboard();

    expect(
      await screen.findByText('No submission details were returned for 4 reported items.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Nothing to grade')).not.toBeInTheDocument();
  });

  it('keeps focusable dashboard links and uses responsive card and panel grids', async () => {
    resolveDashboardData();
    const { container } = renderDashboard();

    const deliveryLink = await screen.findByRole('link', { name: 'Electronics Lab' });
    expect(deliveryLink).toHaveClass('focus-visible:ring-4');
    expect(container.querySelector('.sm\\:grid-cols-2.xl\\:grid-cols-4')).toBeInTheDocument();
    expect(container.querySelector('.xl\\:grid-cols-2.xl\\:items-start')).toBeInTheDocument();
    await userEvent.setup().tab();
    expect(document.activeElement).not.toBe(document.body);
  });
});
