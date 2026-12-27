import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  StudentAssignmentProgress,
  StudentProgressDetail,
} from '@/features/deliveries/model/types';
import { ApiError } from '@/lib/api-client';
import { formatDate } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';

const mocks = vi.hoisted(() => ({ useStudentProgress: vi.fn() }));

vi.mock('@/features/deliveries/queries', () => ({ useStudentProgress: mocks.useStudentProgress }));

import { TeacherDeliveryStudentPage } from './TeacherDeliveryStudentPage';

const DAY = '2026-11-12T12:00:00.000Z';

function assignment(over: Partial<StudentAssignmentProgress>): StudentAssignmentProgress {
  return {
    id: 'a1',
    title: 'Task',
    dueAt: DAY,
    submissionId: null,
    status: 'NOT_SUBMITTED',
    isLate: false,
    isOverdue: false,
    submittedAt: null,
    gradePercent: null,
    level: null,
    ...over,
  };
}

const student: StudentProgressDetail = {
  id: 'st1',
  name: 'Sam Student',
  steamxId: 'SCH-SAM001',
  classSection: { className: 'Grade 8', sectionName: 'A' },
  lessons: [
    { moduleTitle: 'Plants', lessonTitle: 'Roots', completed: true, completedAt: DAY },
    { moduleTitle: 'Plants', lessonTitle: 'Leaves', completed: false, completedAt: null },
    { moduleTitle: 'Energy', lessonTitle: 'Heat', completed: false, completedAt: null },
  ],
  assignments: [
    assignment({ id: 'none', title: 'Anytime task', dueAt: null }),
    // Overdue work comes back as late too; it must not read as submitted.
    assignment({ id: 'over', title: 'Overdue task', isLate: true, isOverdue: true }),
    assignment({
      id: 'graded',
      title: 'Graded task',
      dueAt: '2026-11-01T12:00:00.000Z',
      submissionId: 'sub1',
      status: 'GRADED',
      isLate: true,
      submittedAt: DAY,
      gradePercent: 82.5,
      level: '4-',
    }),
  ],
};

function mockStudent(over: Record<string, unknown> = {}) {
  mocks.useStudentProgress.mockReturnValue({
    data: student,
    isPending: false,
    error: null,
    refetch: vi.fn(),
    ...over,
  });
}

function renderPage(state?: { from: string }) {
  return render(
    <MemoryRouter
      initialEntries={[{ pathname: PATHS.teacher.deliveryStudent('d1', 'st1'), state }]}
    >
      <Routes>
        <Route
          path={PATHS.teacher.deliveryStudent(':id', ':studentId')}
          element={<TeacherDeliveryStudentPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

const row = (text: string) => screen.getByText(text).closest('li');

beforeEach(() => {
  mockStudent();
});

describe('TeacherDeliveryStudentPage', () => {
  it('goes back to the dashboard when opened from it, else to the students', () => {
    const { unmount } = renderPage({ from: PATHS.teacher.dashboard });
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'href',
      PATHS.teacher.dashboard,
    );
    unmount();

    renderPage();
    expect(screen.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument();
  });

  it('lists lessons by module with completion dates', () => {
    renderPage();
    expect(mocks.useStudentProgress).toHaveBeenCalledWith('d1', 'st1');
    expect(screen.getByRole('heading', { level: 1, name: 'Sam Student' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Plants',
      'Energy',
    ]);
    expect(screen.getByText('1 of 3 released lessons completed')).toBeInTheDocument();
    expect(row('Roots')).toHaveTextContent(`Completed ${formatDate(DAY)}`);
    expect(row('Leaves')).toHaveTextContent('Not completed');
  });

  it('lists assignments by due date with status and grade', () => {
    renderPage();
    const section = screen.getByRole('region', { name: 'Assignments' });
    expect(
      within(section)
        .getAllByRole('listitem')
        .map((item) => within(item).getAllByRole('link')[0].textContent),
    ).toEqual(['Graded task', 'Overdue task', 'Anytime task']);
    expect(row('Graded task')).toHaveTextContent('Submitted late');
    expect(row('Graded task')).toHaveTextContent('82.5% · 4-');
    expect(row('Overdue task')).toHaveTextContent('Overdue');
    expect(row('Overdue task')).not.toHaveTextContent('Submitted late');
    expect(row('Anytime task')).toHaveTextContent('No due date');
    expect(screen.getByRole('link', { name: 'Graded task' })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryAssignment('d1', 'graded'),
    );
  });

  it('links to the answers of submitted work only', () => {
    renderPage();
    expect(
      screen
        .getAllByRole('link', { name: /^View answers/ })
        .map((link) => link.getAttribute('href')),
    ).toEqual([PATHS.teacher.teacherSubmissionDetail('d1', 'graded', 'sub1')]);
  });

  it('says so when nothing is released or published', () => {
    mockStudent({ data: { ...student, lessons: [], assignments: [] } });
    renderPage();
    expect(screen.getByText('No lessons released yet.')).toBeInTheDocument();
    expect(screen.getByText('No assignments yet.')).toBeInTheDocument();
  });

  it('shows not found, with a way back, for a student outside the delivery', () => {
    mockStudent({ data: undefined, error: new ApiError(404, 'x', { code: 'NOT_FOUND' }) });
    renderPage();
    expect(screen.getByText('Student not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to students' })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryStudents('d1'),
    );
  });
});
