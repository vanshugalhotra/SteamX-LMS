import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Delivery } from '@/features/deliveries/model/types';
import { PATHS } from '@/lib/paths';
import { useTeacherDashboardToGrade } from '../dashboard/queries';
import { useActiveTeacherDeliveries } from '../deliveries/queries';
import { TeacherLayout } from './TeacherLayout';

vi.mock('@/features/auth/queries', () => ({
  useSession: () => ({ name: 'Ava Teacher', roleKey: 'teacher', steamxId: 'NORTH-AVA' }),
  useLogout: () => ({ isPending: false, mutate: vi.fn() }),
}));
vi.mock('../dashboard/queries', () => ({ useTeacherDashboardToGrade: vi.fn() }));
vi.mock('../deliveries/queries', () => ({ useActiveTeacherDeliveries: vi.fn() }));

function makeDelivery(id: string, label: string, course = 'Robotics'): Delivery {
  return {
    id,
    schoolId: 'school-1',
    course: { id: course, title: course },
    label,
    academicYear: '2026-27',
    status: 'ACTIVE',
    displayName: `${course} - ${label} - 2026-27`,
    subscriptionActive: true,
    activeTeachers: [],
    activeStudentCount: 5,
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
  };
}

function mockDeliveries(deliveries: Delivery[] | undefined) {
  vi.mocked(useActiveTeacherDeliveries).mockReturnValue({
    data: deliveries,
  } as ReturnType<typeof useActiveTeacherDeliveries>);
}

function mockToGrade(total: number | undefined) {
  vi.mocked(useTeacherDashboardToGrade).mockReturnValue({
    data: total === undefined ? undefined : { total, assignments: [] },
  } as unknown as ReturnType<typeof useTeacherDashboardToGrade>);
}

function CurrentPath() {
  const { pathname, search } = useLocation();
  return <p data-testid="path">{pathname + search}</p>;
}

function renderLayout(path: string = PATHS.teacher.dashboard) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<TeacherLayout />}>
          <Route path="*" element={<CurrentPath />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

const nav = () => within(screen.getByRole('navigation', { name: 'Teacher' }));

beforeEach(() => {
  mockDeliveries([
    makeDelivery('d1', 'Grade 5 Blue'),
    makeDelivery('d2', 'Grade 5 Blue', 'Coding'),
  ]);
  mockToGrade(4);
});

describe('TeacherLayout menu', () => {
  it.each([
    PATHS.teacher.delivery('d1'),
    PATHS.teacher.deliveryStudentNew('d1'),
    PATHS.teacher.deliveryStudent('d1', 's1'),
    PATHS.teacher.deliveryLesson('d1', 'l1'),
    PATHS.teacher.deliveryAssignments('d1'),
  ])('keeps the delivery active on %s', (path) => {
    renderLayout(path);

    expect(nav().getByRole('link', { name: 'Grade 5 Blue Robotics' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(nav().getAllByRole('link', { current: 'page' })).toHaveLength(1);
    expect(document.title).toBe('Grade 5 Blue · SteamX LMS');
  });

  it('marks My deliveries on a delivery that is not listed', () => {
    renderLayout(PATHS.teacher.delivery('inactive'));

    expect(nav().getByRole('link', { current: 'page' })).toHaveTextContent('My deliveries');
    expect(document.title).toBe('My deliveries · SteamX LMS');
  });

  it('lists at most 8 deliveries, with a link to the rest', () => {
    mockDeliveries(
      Array.from({ length: 9 }, (_, index) =>
        makeDelivery(`d${String(index)}`, `Class ${String(index)}`),
      ),
    );
    renderLayout();

    expect(nav().getAllByRole('link', { name: /^Class/ })).toHaveLength(8);
    expect(nav().getByRole('link', { name: 'All deliveries' })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveries,
    );
  });

  it('shows how much work waits, and nothing when there is none', () => {
    const { unmount } = renderLayout();
    expect(nav().getByRole('link', { name: /Assignments.*4 to grade/ })).toBeInTheDocument();
    unmount();

    mockToGrade(0);
    renderLayout();
    expect(nav().getByRole('link', { name: 'Assignments' })).toBeInTheDocument();
  });

  it('still works when the deliveries and the count fail to load', () => {
    mockDeliveries(undefined);
    mockToGrade(undefined);
    renderLayout();

    expect(
      nav()
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Dashboard', 'My deliveries', 'Assignments']);
  });

  it('opens as a drawer, and gives the focus back on Escape', async () => {
    const user = userEvent.setup();
    renderLayout();

    const menuButton = screen.getByRole('button', { name: 'Open navigation menu' });
    await user.click(menuButton);
    expect(screen.getByRole('dialog', { name: 'Teacher navigation' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveFocus();
    expect(document.getElementById('teacher-content')).toHaveAttribute('inert');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(menuButton).toHaveFocus();
  });

  it('offers Change password in the account menu', async () => {
    const user = userEvent.setup();
    renderLayout();

    await user.click(screen.getByRole('button', { name: 'Account: Ava Teacher' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Change password' }));
    // Outside the layout routes in the app; here only the address matters.
    expect(screen.getByTestId('path')).toHaveTextContent(PATHS.changePassword);
  });
});

describe('TeacherLayout search', () => {
  it('finds a delivery by class', async () => {
    const user = userEvent.setup();
    renderLayout();

    await user.type(screen.getByRole('combobox'), 'blue');
    await user.click(screen.getByRole('option', { name: /^Grade 5 Blue ?Coding$/ }));
    expect(screen.getByTestId('path')).toHaveTextContent(PATHS.teacher.delivery('d2'));
  });

  it('searches the students of one delivery, telling same-named classes apart', async () => {
    const user = userEvent.setup();
    renderLayout();

    await user.type(screen.getByRole('combobox'), 'Riley');
    await user.click(
      screen.getByRole('option', { name: /^Search students in Grade 5 Blue for "Riley" ?Coding$/ }),
    );
    expect(screen.getByTestId('path')).toHaveTextContent(
      `${PATHS.teacher.deliveryStudents('d2')}?q=Riley`,
    );
  });
});
