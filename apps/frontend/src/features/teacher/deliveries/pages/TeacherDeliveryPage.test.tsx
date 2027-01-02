import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import type { Delivery, ReleaseOutlineResponse } from '@/features/deliveries/model/types';
import { releaseOutlineFixture } from '@/test/fixtures/release-outline';

const mocks = vi.hoisted(() => ({
  useDeliveryMock: vi.fn(),
  useDeliveryReleaseOutlineMock: vi.fn(),
  releaseLesson: vi.fn(),
  unreleaseLesson: vi.fn(),
  unreleaseModule: vi.fn(),
  releaseModule: vi.fn(),
}));

vi.mock('@/features/deliveries/queries', () => ({
  useDelivery: mocks.useDeliveryMock,
  useDeliveryReleaseOutline: mocks.useDeliveryReleaseOutlineMock,
  useReleaseDeliveryLesson: () => ({ mutateAsync: mocks.releaseLesson, isPending: false }),
  useUnreleaseDeliveryLesson: () => ({ mutateAsync: mocks.unreleaseLesson, isPending: false }),
  useUnreleaseDeliveryModule: () => ({ mutateAsync: mocks.unreleaseModule, isPending: false }),
  useReleaseDeliveryModule: () => ({ mutateAsync: mocks.releaseModule, isPending: false }),
  useSetLessonTaught: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

import { TeacherDeliveryPage } from './TeacherDeliveryPage';

const delivery: Delivery = {
  id: 'delivery-1',
  schoolId: 'school-1',
  schoolName: 'Green Valley School',
  course: { id: 'course-1', title: 'Science Grade 6', thumbnail: { key: 'robot' } },
  label: 'Blue Class',
  academicYear: '2026-27',
  status: 'ACTIVE',
  displayName: 'Science Grade 6 - Blue Class - 2026-27',
  subscriptionActive: true,
  activeTeachers: [{ id: 'teacher-1', name: 'Ava Rivers' }],
  activeStudentCount: 24,
  createdAt: '2026-11-18T00:00:00.000Z',
  updatedAt: '2026-11-18T00:00:00.000Z',
};

interface QueryResult<T> {
  data?: T;
  error?: unknown;
  isPending: boolean;
  refetch: ReturnType<typeof vi.fn>;
}

function mockDelivery(overrides: Partial<QueryResult<Delivery>> = {}) {
  const result: QueryResult<Delivery> = {
    data: delivery,
    isPending: false,
    refetch: vi.fn(),
    ...overrides,
  };
  mocks.useDeliveryMock.mockReturnValue(result);
  return result;
}

function mockOutline(overrides: Partial<QueryResult<ReleaseOutlineResponse>> = {}) {
  const result: QueryResult<ReleaseOutlineResponse> = {
    data: releaseOutlineFixture,
    isPending: false,
    refetch: vi.fn(),
    ...overrides,
  };
  mocks.useDeliveryReleaseOutlineMock.mockReturnValue(result);
  return result;
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[PATHS.teacher.delivery('delivery-1')]}>
      <Routes>
        <Route path={PATHS.teacher.delivery(':id')} element={<TeacherDeliveryPage />} />
        <Route path={PATHS.teacher.deliveries} element={<p>My deliveries</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('TeacherDeliveryPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    mocks.useDeliveryMock.mockReset();
    mocks.useDeliveryReleaseOutlineMock.mockReset();
    mocks.releaseLesson.mockReset().mockResolvedValue({});
    mocks.unreleaseLesson.mockReset().mockResolvedValue(undefined);
    mocks.unreleaseModule.mockReset().mockResolvedValue({ succeeded: 1, failures: [] });
    mocks.releaseModule.mockReset().mockResolvedValue({
      moduleId: 'module-1',
      newlyReleased: 1,
      alreadyReleased: 0,
      skippedNotReleasable: 0,
    });
  });

  it.each([
    [{ status: 'INACTIVE' as const, subscriptionActive: true }],
    [{ status: 'ACTIVE' as const, subscriptionActive: false }],
  ])('disables release controls when delivery or subscription is ineligible', (eligibility) => {
    mockDelivery({ data: { ...delivery, ...eligibility } });
    mockOutline();

    renderPage();

    expect(screen.getByText(/Ask your STEAMX admin to/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Release 1 lesson/ })).toBeDisabled();
    for (const name of [/^What plants need/, /^How plants make food/]) {
      expect(screen.getByRole('switch', { name })).toHaveAttribute('aria-disabled', 'true');
    }
  });

  it('shows not found without a retry action for an out-of-scope delivery', () => {
    const notFound = new ApiError(404, 'Not found');
    mockDelivery({ data: undefined, error: notFound });
    mockOutline({ data: undefined, error: notFound });

    renderPage();

    expect(screen.getByText('Delivery not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });
});
