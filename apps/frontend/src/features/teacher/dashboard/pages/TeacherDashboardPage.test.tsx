import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import type {
  TeacherAssignmentsResponse,
  TeacherDashboardDelivery,
  TeacherStudentsAttentionResponse,
  TeacherToGradeResponse,
} from '../model/types';

const mocks = vi.hoisted(() => ({
  deliveries: vi.fn(),
  toGrade: vi.fn(),
  assignments: vi.fn(),
  attention: vi.fn(),
}));

vi.mock('../queries', () => ({
  useTeacherDashboardDeliveries: mocks.deliveries,
  useTeacherDashboardToGrade: mocks.toGrade,
  useTeacherDashboardAssignments: mocks.assignments,
  useTeacherDashboardStudentsAttention: mocks.attention,
}));
vi.mock('../../deliveries/queries', () => ({
  useActiveTeacherDeliveries: () => ({ data: [] }),
}));
vi.mock('@/features/auth/queries', () => ({ useSession: () => ({ name: 'Priya Nair' }) }));

import { TeacherDashboardPage } from './TeacherDashboardPage';

const delivery: TeacherDashboardDelivery = {
  deliveryId: 'd1',
  label: 'Grade 8 A',
  academicYear: '2026-27',
  courseId: 'c1',
  courseTitle: 'Robotics',
  schoolId: 's1',
  schoolName: 'Green Valley',
  enrolledStudents: 28,
  averageProgressPercent: 48,
  ungradedSubmissions: 7,
  releasedLessons: 6,
  totalLessons: 12,
  releaseNudge: null,
  subscriptionActive: true,
  subscriptionEndsOn: null,
};

const toGrade: TeacherToGradeResponse = {
  total: 7,
  assignments: [
    {
      assignmentId: 'a1',
      assignmentTitle: 'Line follower',
      deliveryId: 'd1',
      deliveryLabel: 'Grade 8 A',
      courseTitle: 'Robotics',
      waitingCount: 7,
      oldestSubmittedAt: new Date().toISOString(),
    },
  ],
};

const assignments: TeacherAssignmentsResponse = {
  dueSoon: { total: 0, items: [] },
  overdue: { total: 1, items: [] },
  drafts: {
    total: 1,
    items: [
      {
        assignmentId: 'a2',
        title: 'Gear ratios',
        deliveryId: 'd1',
        deliveryLabel: 'Grade 8 A',
        courseTitle: 'Robotics',
        createdAt: '2026-12-30T10:00:00.000Z',
      },
    ],
  },
};

const attention: TeacherStudentsAttentionResponse = {
  total: 1,
  items: [
    {
      studentId: 'u1',
      studentName: 'Aarav Shah',
      deliveryId: 'd1',
      deliveryLabel: 'Grade 8 A',
      courseTitle: 'Robotics',
      reason: 'OVERDUE_NOT_SUBMITTED',
      lastActivityAt: null,
      overdueCount: 3,
    },
  ],
};

const loaded = <T,>(data: T) => ({ data, isPending: false, isError: false, refetch: vi.fn() });
const pending = () => ({ data: undefined, isPending: true, isError: false, refetch: vi.fn() });
const failed = () => ({
  data: undefined,
  isPending: false,
  isError: true,
  error: new ApiError(503, 'unavailable'),
  refetch: vi.fn(),
});

const nothingToGrade = { total: 0, assignments: [] };

function Search() {
  return <output data-testid="search">{useLocation().search}</output>;
}

function renderPage(url: string = PATHS.teacher.dashboard) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <TeacherDashboardPage />
      <Search />
    </MemoryRouter>,
  );
}

function banner() {
  const header = screen.getByRole('heading', { level: 1 }).closest('header');
  if (!header) throw new Error('The banner is missing');
  return header;
}
const summary = () => within(screen.getByRole('list', { name: 'Summary' }));

beforeEach(() => {
  mocks.deliveries.mockReturnValue(loaded([delivery]));
  mocks.toGrade.mockReturnValue(loaded(toGrade));
  mocks.assignments.mockReturnValue(loaded(assignments));
  mocks.attention.mockReturnValue(loaded(attention));
});

describe('TeacherDashboardPage', () => {
  it('shows what is waiting in each delivery and links to its sections', () => {
    renderPage();

    const name = 'Grade 8 A, Robotics';
    expect(screen.getByRole('link', { name: `7 to grade in ${name}` })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryAssignments('d1'),
    );
    expect(screen.getByRole('link', { name: `Students in ${name}` })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryStudents('d1'),
    );
  });

  it('offers to grade the longest waiting work first', () => {
    renderPage();

    expect(banner()).toHaveTextContent('7 submissions are waiting for you.');
    expect(banner()).toHaveTextContent('Waiting longest: since today');
    expect(within(banner()).getByRole('heading', { name: 'Line follower' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start grading: Line follower' })).toHaveAttribute(
      'href',
      `${PATHS.teacher.deliveryAssignmentSubmissions('d1', 'a1')}?state=SUBMITTED`,
    );
  });

  it('links each summary number to its list', () => {
    renderPage();

    expect(summary().getByRole('link', { name: /^7 To grade/ })).toHaveAttribute(
      'href',
      `${PATHS.teacher.assignments}?view=TO_GRADE`,
    );
    expect(
      summary().getByRole('link', { name: /Due in 7 days Nothing due soon 1 past due/ }),
    ).toHaveAttribute('href', `${PATHS.teacher.assignments}?view=DUE_THIS_WEEK`);
    expect(summary().getByRole('link', { name: /^1 Drafts/ })).toHaveAttribute(
      'href',
      `${PATHS.teacher.assignments}?view=DRAFT`,
    );
  });

  it('moves to the students from their summary number', async () => {
    renderPage();

    await userEvent.click(summary().getByRole('button', { name: /^1 Students to check/ }));

    expect(screen.getByRole('heading', { name: 'Students to check' })).toHaveFocus();
  });

  it('keeps the assignment tab in the URL and moves between tabs with the keyboard', async () => {
    renderPage(`${PATHS.teacher.dashboard}?work=drafts`);

    expect(screen.getByRole('tab', { name: /Drafts/ })).toHaveAttribute('aria-selected', 'true');
    const panel = within(screen.getByRole('tabpanel'));
    expect(panel.getByRole('link', { name: /Gear ratios/ })).toBeInTheDocument();

    screen.getByRole('tab', { name: /Drafts/ }).focus();
    await userEvent.keyboard('{ArrowLeft}');

    expect(screen.getByRole('tab', { name: /Past due/ })).toHaveFocus();
    expect(screen.getByTestId('search')).toHaveTextContent('?work=past');
  });

  it('suggests releasing lessons when nothing waits for a grade', () => {
    mocks.toGrade.mockReturnValue(loaded(nothingToGrade));
    mocks.deliveries.mockReturnValue(
      loaded([{ ...delivery, releaseNudge: 'NOTHING_RELEASED' as const }]),
    );
    renderPage();

    expect(banner()).toHaveTextContent('Nothing to grade. One of your classes is waiting.');
    expect(banner()).toHaveTextContent('Nothing released yet.');
    expect(within(banner()).getByRole('link', { name: 'Release lessons' })).toHaveAttribute(
      'href',
      PATHS.teacher.delivery('d1'),
    );
  });

  it('points to students who fell behind when no class waits', async () => {
    mocks.toGrade.mockReturnValue(loaded(nothingToGrade));
    renderPage();

    expect(
      within(banner()).getByRole('heading', { name: '1 student to check' }),
    ).toBeInTheDocument();

    await userEvent.click(within(banner()).getByRole('button', { name: 'See students' }));

    expect(screen.getByRole('heading', { name: 'Students to check' })).toHaveFocus();
  });

  it('says the teacher is caught up only when every list has loaded', () => {
    mocks.toGrade.mockReturnValue(loaded(nothingToGrade));
    mocks.attention.mockReturnValue(failed());
    const { unmount } = renderPage();

    expect(banner()).not.toHaveTextContent('caught up');
    unmount();

    mocks.attention.mockReturnValue(loaded({ total: 0, items: [] }));
    renderPage();

    expect(banner()).toHaveTextContent("You're all caught up.");
  });

  it('shows each list as loading without numbers', () => {
    for (const mock of Object.values(mocks)) mock.mockReturnValue(pending());
    renderPage();

    expect(screen.getByRole('status', { name: 'Loading your next step' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading assignments' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Start grading/ })).not.toBeInTheDocument();
  });

  it('retries only the list that failed and keeps the others', async () => {
    const query = failed();
    mocks.assignments.mockReturnValue(query);
    renderPage();

    expect(screen.getByRole('alert')).toHaveTextContent("We couldn't load assignments.");
    expect(summary().getByRole('link', { name: /Drafts/ })).toHaveTextContent("Couldn't load");
    expect(screen.getByRole('link', { name: /Start grading/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(query.refetch).toHaveBeenCalledOnce();
  });

  it('only explains what to do without an active delivery', () => {
    mocks.deliveries.mockReturnValue(loaded([]));
    renderPage();

    expect(screen.getByText('You have no active deliveries')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Summary' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Start grading/ })).not.toBeInTheDocument();
  });

  it('puts the class that needs a step first and names its action', () => {
    mocks.deliveries.mockReturnValue(
      loaded([
        delivery,
        { ...delivery, deliveryId: 'd2', label: 'Grade 7 B', enrolledStudents: 0 },
      ]),
    );
    renderPage();

    const titles = screen.getAllByRole('heading', { level: 3, name: /Grade/ });
    expect(titles.map((title) => title.textContent)).toEqual(['Grade 7 B', 'Grade 8 A']);
    expect(
      screen.getByRole('link', { name: 'Add students in Grade 7 B, Robotics' }),
    ).toHaveAttribute('href', PATHS.teacher.deliveryStudents('d2'));
  });
});
