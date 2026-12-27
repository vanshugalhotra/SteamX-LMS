import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';

const mocks = vi.hoisted(() => ({
  useDelivery: vi.fn(),
  useOutline: vi.fn(),
  useContent: vi.fn(),
  release: vi.fn(),
  unrelease: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { success: mocks.toastSuccess, error: vi.fn() } }));
vi.mock('@/features/deliveries/queries', () => ({
  useDelivery: mocks.useDelivery,
  useReleaseDeliveryLesson: () => ({ mutateAsync: mocks.release, isPending: false }),
  useUnreleaseDeliveryLesson: () => ({ mutateAsync: mocks.unrelease, isPending: false }),
}));
vi.mock('../lessons/queries', () => ({ useTeacherLessonOutline: mocks.useOutline }));
vi.mock('@/features/student/queries', () => ({ useStudentLessonContent: mocks.useContent }));
vi.mock('@/features/student/components/StudentLessonContent', () => ({
  StudentLessonContent: ({ lessonId }: { lessonId: string }) => <p>content for {lessonId}</p>,
}));

import { TeacherLessonPage } from './TeacherLessonPage';

const lessons = [
  {
    id: 'l1',
    title: 'Intro',
    position: 1,
    audience: 'TEACHER_ONLY',
    released: false,
    releasable: false,
    moduleId: 'm1',
    modulePosition: 1,
  },
  {
    id: 'l2',
    title: 'Planets',
    position: 2,
    audience: 'STUDENT',
    released: false,
    releasable: true,
    moduleId: 'm1',
    modulePosition: 1,
  },
  {
    id: 'l3',
    title: 'Stars',
    position: 1,
    audience: 'STUDENT',
    released: true,
    releasable: true,
    moduleId: 'm2',
    modulePosition: 2,
  },
];
const outline = {
  lessons,
  modules: [
    { id: 'm1', title: 'Module One', position: 1, lessons: lessons.slice(0, 2) },
    { id: 'm2', title: 'Module Two', position: 2, lessons: lessons.slice(2) },
  ],
};

function mockOutline(over: Record<string, unknown> = {}) {
  mocks.useOutline.mockReturnValue({
    outline,
    isPending: false,
    error: null,
    refetch: vi.fn(),
    ...over,
  });
}
function mockContent(over: Record<string, unknown> = {}) {
  mocks.useContent.mockReturnValue({
    data: { lessonId: 'l2', title: 'Planets', blocks: [], assets: [] },
    isPending: false,
    error: null,
    refetch: vi.fn(),
    ...over,
  });
}

function renderPage(lessonId = 'l2') {
  return render(
    <MemoryRouter initialEntries={[PATHS.teacher.deliveryLesson('d1', lessonId)]}>
      <Routes>
        <Route
          path={PATHS.teacher.deliveryLesson(':id', ':lessonId')}
          element={<TeacherLessonPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.useDelivery.mockReturnValue({
    data: {
      displayName: 'Science - Blue',
      course: { title: 'Science' },
      status: 'ACTIVE',
      subscriptionActive: true,
    },
    isPending: false,
    error: null,
    refetch: vi.fn(),
  });
  mockOutline();
  mockContent();
});

describe('TeacherLessonPage', () => {
  it('opens an unreleased student lesson with a Not released badge and no completion action', () => {
    renderPage('l2');
    expect(screen.getByText('content for l2')).toBeInTheDocument();
    expect(screen.getAllByText('Not released').length).toBeGreaterThan(0);
    expect(
      screen.queryByRole('button', { name: /mark complete|complete/i }),
    ).not.toBeInTheDocument();
    expect(mocks.useContent).toHaveBeenCalledWith('d1', 'l2', true);
  });

  it('shows a Teacher only badge for teacher-only lessons', () => {
    mockContent({ data: { lessonId: 'l1', title: 'Intro', blocks: [], assets: [] } });
    renderPage('l1');
    expect(screen.getAllByText('Teacher only').length).toBeGreaterThan(0);
    expect(screen.getByText('content for l1')).toBeInTheDocument();
  });

  it('releases the lesson from its page', async () => {
    renderPage('l2');
    await userEvent.click(screen.getByRole('button', { name: 'Release Planets' }));
    expect(mocks.release).toHaveBeenCalledWith({ deliveryId: 'd1', lessonId: 'l2' });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Planets released');
  });

  it('asks before unreleasing the lesson', async () => {
    mockContent({ data: { lessonId: 'l3', title: 'Stars', blocks: [], assets: [] } });
    renderPage('l3');
    await userEvent.click(screen.getByRole('button', { name: 'Unrelease Stars' }));
    expect(mocks.unrelease).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Unrelease Stars?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Unrelease' }));
    expect(mocks.unrelease).toHaveBeenCalledWith({ deliveryId: 'd1', lessonId: 'l3' });
  });

  it('offers no release for a teacher-only lesson', () => {
    renderPage('l1');
    expect(screen.queryByRole('button', { name: /^(Release|Unrelease)/ })).not.toBeInTheDocument();
  });

  it('links previous and next across modules in outline order', () => {
    renderPage('l2');
    expect(screen.getByRole('link', { name: /Previous/ })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryLesson('d1', 'l1'),
    );
    expect(screen.getByRole('link', { name: /Next lesson/ })).toHaveAttribute(
      'href',
      PATHS.teacher.deliveryLesson('d1', 'l3'),
    );
  });

  it('disables Previous on the first lesson and Next on the last', () => {
    mockContent({ data: { lessonId: 'l1', title: 'Intro', blocks: [], assets: [] } });
    const { unmount } = renderPage('l1');
    expect(screen.getByRole('button', { name: /Previous/ })).toBeDisabled();
    unmount();
    mockContent({ data: { lessonId: 'l3', title: 'Stars', blocks: [], assets: [] } });
    renderPage('l3');
    expect(screen.getByRole('button', { name: /Next lesson/ })).toBeDisabled();
  });

  it('says the lesson cannot be opened on 403 SUBSCRIPTION_EXPIRED', () => {
    mockContent({
      data: undefined,
      error: new ApiError(403, 'x', { code: 'SUBSCRIPTION_EXPIRED' }),
    });
    renderPage('l2');
    expect(screen.getByText(/can't be opened while/)).toBeInTheDocument();
  });

  it('explains a content 404 of an inactive delivery', () => {
    mocks.useDelivery.mockReturnValue({
      data: {
        displayName: 'Science - Blue',
        course: { title: 'Science' },
        status: 'INACTIVE',
        subscriptionActive: true,
      },
      isPending: false,
      error: null,
      refetch: vi.fn(),
    });
    mockContent({ data: undefined, error: new ApiError(404, 'x', { code: 'NOT_FOUND' }) });
    renderPage('l2');
    expect(screen.getByText(/This delivery is inactive/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Release Planets' })).toBeDisabled();
    expect(screen.getByText(/can't be opened while/)).toBeInTheDocument();
  });

  it('shows Lesson unavailable on a content 404', () => {
    mockContent({ data: undefined, error: new ApiError(404, 'x', { code: 'NOT_FOUND' }) });
    renderPage('l2');
    expect(screen.getByText(/Lesson unavailable/)).toBeInTheDocument();
  });

  it('offers a retry for other content errors', async () => {
    const refetch = vi.fn();
    mockContent({ data: undefined, error: new ApiError(500, 'boom'), refetch });
    renderPage('l2');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('does not request content for a lesson missing from the outline', () => {
    renderPage('nope');
    expect(screen.getByRole('heading', { name: 'Lesson unavailable' })).toBeInTheDocument();
    expect(mocks.useContent).toHaveBeenCalledWith('d1', 'nope', false);
  });

  it('shows the unavailable state when the delivery is not found', () => {
    mockOutline({ outline: undefined, error: new ApiError(404, 'x', { code: 'NOT_FOUND' }) });
    renderPage('l2');
    expect(screen.getByRole('heading', { name: 'Lesson unavailable' })).toBeInTheDocument();
  });
});
