import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useTeacherDeliverySearch } from '@/features/teacher/deliveries/queries';
import { fetchAllDeliveryAssignments } from '../api/api';
import type { DeliveryAssignmentSummary } from '../model/types';
import { TeacherAssignmentWorkspacePage } from './TeacherAssignmentWorkspacePage';
import type { TeacherOutletContext } from '../../components/TeacherLayout';

vi.mock('@/features/teacher/deliveries/api/api', () => ({
  fetchTeacherDeliveries: vi.fn(),
}));
vi.mock('../api/api', () => ({
  fetchDeliveryAssignments: vi.fn(),
  fetchAllDeliveryAssignments: vi.fn(),
  publishDeliveryAssignment: vi.fn(),
  unpublishDeliveryAssignment: vi.fn(),
  deleteDeliveryAssignment: vi.fn(),
}));
vi.mock('@/features/teacher/deliveries/queries', () => ({
  useTeacherDeliverySearch: vi.fn(),
}));

const mockedFetchAssignments = vi.mocked(fetchAllDeliveryAssignments);
const mockedUseTeacherDeliverySearch = vi.mocked(useTeacherDeliverySearch);

function TeacherTestLayout() {
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  return (
    <>
      <div ref={setHeaderSlot} />
      <Outlet
        context={
          {
            headerSlot,
            setHeaderSlotActive: vi.fn(),
          } satisfies TeacherOutletContext
        }
      />
    </>
  );
}

const assignment: DeliveryAssignmentSummary = {
  id: 'assignment-1',
  title: 'Label the parts of a robot',
  status: 'PUBLISHED',
  dueAt: '2026-12-18T00:00:00.000Z',
  moduleId: 'module-1',
  lessonId: 'lesson-1',
  anchorReleased: true,
  sourceTemplateId: null,
  allowResubmission: true,
  hasRubric: false,
  itemCount: 4,
  submissionCount: 3,
  submittedCount: 3,
  gradedCount: 2,
  publishedAt: '2026-12-10T00:00:00.000Z',
  createdAt: '2026-12-10T00:00:00.000Z',
  updatedAt: '2026-12-10T00:00:00.000Z',
};

const pastDelivery = {
  id: 'delivery-old',
  schoolId: 'school-1',
  course: { id: 'course-1', title: 'Robotics' },
  label: 'Robotics',
  academicYear: '2025-26',
  status: 'ACTIVE',
  displayName: 'Robotics - 2025-26',
  subscriptionActive: false,
  activeTeachers: [],
  activeStudentCount: 5,
  createdAt: '2026-12-10T00:00:00.000Z',
  updatedAt: '2026-12-10T00:00:00.000Z',
};

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <Routes>
          <Route element={<TeacherTestLayout />}>
            <Route path="*" element={<TeacherAssignmentWorkspacePage />} />
          </Route>
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedFetchAssignments.mockReset();
  mockedUseTeacherDeliverySearch.mockReset();
  mockedUseTeacherDeliverySearch.mockReturnValue({
    data: [
      {
        ...pastDelivery,
        id: 'delivery-1',
        displayName: 'Robotics basics - 2026-27',
        subscriptionActive: true,
      },
      pastDelivery,
    ],
    isPending: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useTeacherDeliverySearch>);
  mockedFetchAssignments.mockResolvedValue([assignment]);
});

describe('TeacherAssignmentWorkspacePage', () => {
  it('shows what waits for a grade and links to it', async () => {
    renderPage();

    expect(await screen.findByText('Label the parts of a robot')).toBeInTheDocument();
    expect(screen.getByText('3 of 5 submitted')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Grade 1 for/ })).toHaveAttribute(
      'href',
      '/steamx/teacher/deliveries/delivery-1/assignments/assignment-1/submissions?state=SUBMITTED',
    );
    expect(screen.getByRole('button', { name: /^1\s*To grade/ })).toBeInTheDocument();
  });

  it('filters by the header numbers and offers to clear', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Label the parts of a robot');

    await user.click(screen.getByRole('button', { name: /^0\s*Drafts/ }));
    expect(await screen.findByText('No assignments match your filters')).toBeInTheDocument();
    // The numbers cover all work, whatever the filter.
    expect(screen.getByRole('button', { name: /^1\s*To grade/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('Label the parts of a robot')).toBeInTheDocument();
  });

  it('loads past deliveries only when asked, without grading', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Label the parts of a robot');
    expect(mockedFetchAssignments).toHaveBeenCalledTimes(1);

    mockedFetchAssignments.mockResolvedValue([{ ...assignment, id: 'old', title: 'Old work' }]);
    await user.click(screen.getByRole('checkbox', { name: 'Include past deliveries' }));
    await screen.findByText('Old work');
    const row = screen.getAllByRole('article')[1];
    expect(within(row).getByRole('link', { name: 'View submissions' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Edit' })).toBeDisabled();
    expect(within(row).getByText(/no current subscription/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^1\s*To grade/ })).toBeInTheDocument();
  });

  it('keeps the other rows when one delivery fails to load', async () => {
    const user = userEvent.setup();
    let failing = true;
    mockedFetchAssignments.mockImplementation((id) =>
      id === 'delivery-old' && failing
        ? Promise.reject(new Error('network'))
        : Promise.resolve([{ ...assignment, id, title: `Work of ${id}` }]),
    );
    renderPage();
    await user.click(await screen.findByRole('checkbox', { name: 'Include past deliveries' }));

    expect(await screen.findByText(/Couldn't load Robotics - 2025-26/)).toBeInTheDocument();
    expect(screen.getByText('Work of delivery-1')).toBeInTheDocument();
    failing = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Work of delivery-old')).toBeInTheDocument();
  });
});
