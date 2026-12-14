import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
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
  allowResubmission: true,
  hasRubric: false,
  itemCount: 4,
  submissionCount: 3,
  gradedCount: 2,
  publishedAt: '2026-12-10T00:00:00.000Z',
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
        id: 'delivery-1',
        schoolId: 'school-1',
        course: { id: 'course-1', title: 'Robotics' },
        label: 'Robotics basics',
        academicYear: '2026-27',
        status: 'ACTIVE',
        displayName: 'Robotics basics - 2026-27',
        subscriptionActive: true,
        createdAt: '2026-12-10T00:00:00.000Z',
        updatedAt: '2026-12-10T00:00:00.000Z',
      },
    ],
    isPending: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useTeacherDeliverySearch>);
  mockedFetchAssignments.mockResolvedValue([assignment]);
});

describe('TeacherAssignmentWorkspacePage', () => {
  it('renders the teacher workspace assignment list from real API data', async () => {
    renderPage();

    expect(await screen.findByText('Label the parts of a robot')).toBeInTheDocument();
    expect(screen.getByText('Robotics basics - 2026-27')).toBeInTheDocument();
  });

  it('filters assignments and searches across class and title context', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByText('Label the parts of a robot');
    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(mockedFetchAssignments).toHaveBeenLastCalledWith('delivery-1', 'PUBLISHED');

    await user.type(
      screen.getByRole('searchbox', { name: 'Search classes and assignments' }),
      'robot',
    );
    expect(screen.getByText('Label the parts of a robot')).toBeInTheDocument();
  });
});
