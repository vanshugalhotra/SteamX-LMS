import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useTeacherDeliverySearch } from '@/features/teacher/deliveries/queries';
import { fetchAllDeliveryAssignments } from '../api/api';
import type { DeliveryAssignmentSummary } from '../model/types';
import { TeacherAssignmentWorkspacePage } from './TeacherAssignmentWorkspacePage';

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
        <TeacherAssignmentWorkspacePage />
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
