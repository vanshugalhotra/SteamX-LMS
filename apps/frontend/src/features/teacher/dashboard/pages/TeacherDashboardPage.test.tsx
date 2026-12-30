import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  TeacherStudentAttentionItem,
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
vi.mock('../../deliveries/queries', () => ({ useActiveTeacherDeliveries: () => ({ data: [] }) }));
vi.mock('@/features/auth/queries', () => ({ useSession: vi.fn() }));

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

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
  subscriptionEndsOn: null,
};

const toGrade: TeacherToGradeResponse = {
  total: 15,
  assignments: [
    {
      assignmentId: 'assignment-1',
      assignmentTitle: 'Label the robot',
      deliveryId: 'delivery-1',
      deliveryLabel: 'Grade 7',
      courseTitle: 'Electronics Lab',
      waitingCount: 12,
      oldestSubmittedAt: daysAgo(7),
    },
    {
      assignmentId: 'assignment-2',
      assignmentTitle: 'Design journal',
      deliveryId: 'delivery-1',
      deliveryLabel: 'Grade 7',
      courseTitle: 'Electronics Lab',
      waitingCount: 3,
      oldestSubmittedAt: daysAgo(1),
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
  overdue: {
    total: 1,
    items: [
      {
        assignmentId: 'past-assignment',
        title: 'Name the parts',
        deliveryId: 'delivery-1',
        deliveryLabel: 'Grade 7',
        courseTitle: 'Electronics Lab',
        dueAt: daysAgo(3),
        submittedCount: 10,
        enrolledCount: 12,
      },
    ],
  },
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

function attentionItem(
  id: string,
  studentName: string,
  overrides: Partial<TeacherStudentAttentionItem> = {},
): TeacherStudentAttentionItem {
  return {
    studentId: id,
    studentName,
    deliveryId: 'delivery-1',
    deliveryLabel: 'Grade 7',
    courseTitle: 'Electronics Lab',
    reason: 'OVERDUE_NOT_SUBMITTED',
    lastActivityAt: null,
    overdueCount: 2,
    ...overrides,
  };
}

const attention: TeacherStudentsAttentionResponse = {
  total: 2,
  items: [
    attentionItem('student-2', 'Diya Sharma', { lastActivityAt: daysAgo(16) }),
    attentionItem('student-3', 'Nikhil Das', {
      reason: 'INACTIVE',
      lastActivityAt: daysAgo(20),
      overdueCount: null,
    }),
  ],
};

let queryClient: QueryClient;

function renderDashboard(search = '') {
  return render(
    <MemoryRouter initialEntries={[PATHS.teacher.dashboard + search]}>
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

  it.each([
    {
      name: 'no subscription',
      overrides: { subscriptionActive: false, enrolledStudents: 0 },
      note: /You can't grade or release.*3 submissions waiting/,
      action: null,
    },
    {
      name: 'no students',
      overrides: { enrolledStudents: 0, releaseNudge: null },
      note: 'No students yet.',
      action: ['Add students', PATHS.teacher.deliveryStudents('delivery-1')],
    },
    {
      name: 'nothing released',
      overrides: { releaseNudge: 'NOTHING_RELEASED' as const },
      note: /Students see no lessons/,
      action: ['Release lessons', PATHS.teacher.delivery('delivery-1')],
    },
    {
      name: 'almost finished',
      overrides: {},
      note: /Release the next lesson/,
      action: ['Release lessons', PATHS.teacher.delivery('delivery-1')],
    },
  ])('shows the next step of a delivery: $name', async ({ overrides, note, action }) => {
    resolveDashboardData();
    vi.mocked(fetchTeacherDashboardDeliveries).mockResolvedValue([{ ...delivery, ...overrides }]);
    renderDashboard();

    expect(await screen.findByText(note)).toBeInTheDocument();
    const panel = within(screen.getByRole('region', { name: 'My deliveries' }));
    if (action) {
      expect(screen.getByRole('link', { name: new RegExp(action[0]) })).toHaveAttribute(
        'href',
        action[1],
      );
    } else {
      expect(panel.queryByRole('link', { name: /Add students|Release lessons/ })).toBeNull();
    }
  });

  it('offers retry for a temporary failure without hiding other panels', async () => {
    const user = userEvent.setup();
    resolveDashboardData();
    vi.mocked(fetchTeacherDashboardAssignments)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(assignments);

    renderDashboard();

    expect(await screen.findByText(/We couldn't load assignments/)).toBeInTheDocument();
    expect(screen.getByText('Label the robot')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('tab', { name: 'Due in 7 days 12' })).toBeInTheDocument();
    expect(fetchTeacherDashboardAssignments).toHaveBeenCalledTimes(2);
  });
});
