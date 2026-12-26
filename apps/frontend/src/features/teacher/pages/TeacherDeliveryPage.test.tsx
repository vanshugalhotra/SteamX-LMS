import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
}));

import { TeacherDeliveryPage } from './TeacherDeliveryPage';

const delivery: Delivery = {
  id: 'delivery-1',
  schoolId: 'school-1',
  course: { id: 'course-1', title: 'Science Grade 6' },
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

  it('shows a loading state while the delivery details are loading', () => {
    mockDelivery({ data: undefined, isPending: true });
    mockOutline({ data: undefined, isPending: true });

    renderPage();

    expect(screen.getByRole('status')).toHaveTextContent('Loading delivery details');
  });

  it('shows delivery details, release controls, student progress, and back navigation', async () => {
    mockDelivery();
    mockOutline();

    renderPage();

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(delivery.displayName);
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('Plants and Energy')).toBeInTheDocument();
    expect(screen.getByText('How plants make food')).toBeInTheDocument();
    expect(screen.getAllByText('Released')).toHaveLength(2);
    expect(screen.getByText('1 of 2 student lessons released')).toBeInTheDocument();
    expect(screen.getAllByText('Teacher only')).toHaveLength(2);
    const teacherOnlyRow = screen.getByText('Teacher lab notes').closest('li');
    if (!(teacherOnlyRow instanceof HTMLElement)) {
      throw new Error('Expected the teacher-only lesson row to be rendered.');
    }
    expect(within(teacherOnlyRow).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('Release 1 lesson')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Unrelease module/ })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Lessons in Plants and Energy' }),
    ).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(
      within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', {
        name: 'My deliveries',
      }),
    );
    expect(screen.getByText('My deliveries')).toBeInTheDocument();
  });

  it.each([
    [{ status: 'INACTIVE' as const, subscriptionActive: true }],
    [{ status: 'ACTIVE' as const, subscriptionActive: false }],
  ])('disables release controls when delivery or subscription is ineligible', (eligibility) => {
    mockDelivery({ data: { ...delivery, ...eligibility } });
    mockOutline();

    renderPage();

    expect(screen.getByText(/Ask your SteamX admin to/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Release 1 lesson/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Release What plants need' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Unrelease How plants make food' })).toBeDisabled();
  });

  it('shows Lessons | Students | Assignments tabs with Lessons active', () => {
    mockDelivery();
    mockOutline();

    renderPage();

    const tabs = screen.getByRole('navigation', { name: 'Delivery sections' });
    expect(within(tabs).getByRole('link', { name: 'Lessons' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(tabs).getByRole('link', { name: 'Students' })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryStudents('delivery-1'),
    );
    expect(within(tabs).getByRole('link', { name: 'Assignments' })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryAssignments('delivery-1'),
    );
  });

  it('shows and expands modules and lessons returned by the release outline endpoint', async () => {
    const user = userEvent.setup();
    mockDelivery();
    mockOutline();
    renderPage();

    expect(screen.getByText('Plants and Energy')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 lessons released')).toBeInTheDocument();
    expect(screen.getByText('How plants make food')).toBeInTheDocument();
    expect(screen.getByText('What plants need')).toBeInTheDocument();

    const moduleToggle = screen.getByRole('button', { name: 'Lessons in Plants and Energy' });
    await user.click(moduleToggle);
    expect(moduleToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('How plants make food')).not.toBeInTheDocument();

    await user.click(moduleToggle);
    expect(screen.getByText('How plants make food')).toBeInTheDocument();
  });

  it('shows an empty state when the delivery has no active outline', () => {
    mockDelivery();
    mockOutline({ data: { modules: [] } });

    renderPage();

    expect(screen.getByText('No active modules available')).toBeInTheDocument();
  });

  it('allows retrying a failed request', async () => {
    const user = userEvent.setup();
    const deliveryRefetch = vi.fn();
    const outlineRefetch = vi.fn();
    mockDelivery({
      data: undefined,
      error: new ApiError(500, 'Request failed'),
      refetch: deliveryRefetch,
    });
    mockOutline({
      data: undefined,
      error: new ApiError(500, 'Request failed'),
      refetch: outlineRefetch,
    });

    renderPage();

    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong on our side');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(deliveryRefetch).toHaveBeenCalledOnce();
    expect(outlineRefetch).toHaveBeenCalledOnce();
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
