import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReleaseOutlineResponse } from '../model/types';
import { createReleaseLesson, releaseOutlineFixture } from '@/test/fixtures/release-outline';
import { formatDate } from '@/lib/date-helper';

const mocks = vi.hoisted(() => ({
  releaseLesson: vi.fn(),
  unreleaseLesson: vi.fn(),
  unreleaseModule: vi.fn(),
  releaseModule: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),

  releaseModulePending: false,
}));

vi.mock('sonner', () => ({
  toast: { error: mocks.toastError, success: mocks.toastSuccess },
}));

vi.mock('@/components/ui/confirm-dialog', async () => {
  const { ConfirmDialogMock } = await import('@/test/mocks/confirm-dialog');
  return { ConfirmDialog: ConfirmDialogMock };
});

vi.mock('../queries', () => ({
  useReleaseDeliveryLesson: () => ({
    mutateAsync: mocks.releaseLesson,
    isPending: false,
  }),
  useUnreleaseDeliveryLesson: () => ({
    mutateAsync: mocks.unreleaseLesson,
    isPending: false,
  }),
  useUnreleaseDeliveryModule: () => ({
    mutateAsync: mocks.unreleaseModule,
    isPending: false,
  }),
  useReleaseDeliveryModule: () => ({
    mutateAsync: mocks.releaseModule,
    isPending: mocks.releaseModulePending,
  }),
}));

import { DeliveryReleaseOutline } from './DeliveryReleaseOutline';

function renderOutline(releaseDisabled = false) {
  return render(
    <DeliveryReleaseOutline
      deliveryId="delivery-1"
      outline={releaseOutlineFixture}
      releaseDisabled={releaseDisabled}
    />,
  );
}

describe('DeliveryReleaseOutline release controls', () => {
  beforeEach(() => {
    sessionStorage.clear();
    mocks.releaseLesson.mockReset().mockResolvedValue({});
    mocks.unreleaseLesson.mockReset().mockResolvedValue(undefined);
    mocks.unreleaseModule.mockReset().mockResolvedValue({ succeeded: 1, failures: [] });
    mocks.releaseModule.mockReset().mockResolvedValue({
      moduleId: 'module-1',
      newlyReleased: 1,
      alreadyReleased: 1,
      skippedNotReleasable: 1,
    });
    mocks.toastError.mockReset();
    mocks.toastSuccess.mockReset();

    mocks.releaseModulePending = false;
  });

  it('releases and unreleases eligible student lessons, showing status and release date', async () => {
    const user = userEvent.setup();
    renderOutline();

    expect(screen.getAllByText(`Released ${formatDate('2026-11-18T12:00:00.000Z')}`)).toHaveLength(
      2,
    );
    expect(screen.getByText('Not released')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Release What plants need' }));
    expect(mocks.releaseLesson).toHaveBeenCalledWith({
      deliveryId: 'delivery-1',
      lessonId: 'unreleased-lesson',
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('What plants need released');

    await user.click(screen.getByRole('button', { name: 'Unrelease How plants make food' }));
    expect(screen.getByText('Unrelease How plants make food?')).toBeInTheDocument();
    expect(screen.getByText(/Students lose this lesson.*Their work is kept/)).toBeInTheDocument();
    expect(mocks.unreleaseLesson).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Confirm Unrelease' }));
    expect(mocks.unreleaseLesson).toHaveBeenCalledWith({
      deliveryId: 'delivery-1',
      lessonId: 'released-lesson',
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('How plants make food unreleased');
    mocks.releaseLesson.mockRejectedValueOnce(new Error('release failed'));
    await user.click(screen.getByRole('button', { name: 'Release What plants need' }));
    expect(mocks.toastError).toHaveBeenCalledOnce();

    await user.click(screen.getByRole('button', { name: 'Release 1 lesson in Plants and Energy' }));
    expect(mocks.releaseModule).toHaveBeenCalledWith({
      deliveryId: 'delivery-1',
      moduleId: 'module-1',
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('1 lesson released');
  });

  it('disables release and unrelease while blocked or working', () => {
    const { unmount } = renderOutline(true);
    const expectAllDisabled = () => {
      for (const button of screen.getAllByRole('button', { name: /^(Release|Unrelease) / })) {
        expect(button).toBeDisabled();
      }
    };
    expect(screen.getAllByRole('button', { name: /^(Release|Unrelease) / })).toHaveLength(5);
    expectAllDisabled();
    unmount();

    mocks.releaseModulePending = true;
    renderOutline();
    expectAllDisabled();
  });

  it('opens the first module with lessons to release and remembers what was opened', async () => {
    const user = userEvent.setup();
    const [plants] = releaseOutlineFixture.modules;
    const outline: ReleaseOutlineResponse = {
      modules: [
        { ...plants, id: 'done', title: 'Done', releasedCount: 2, lessons: [] },
        { ...plants, id: 'next', title: 'Next', lessons: [] },
        { ...plants, id: 'later', title: 'Later', lessons: [] },
      ],
    };
    const isOpen = (title: string) =>
      screen.getByRole('button', { name: `Lessons in ${title}` }).getAttribute('aria-expanded');
    const { unmount } = render(<DeliveryReleaseOutline deliveryId="d1" outline={outline} />);
    expect(['Done', 'Next', 'Later'].map(isOpen)).toEqual(['false', 'true', 'false']);

    await user.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(['Done', 'Next', 'Later'].map(isOpen)).toEqual(['true', 'true', 'true']);
    await user.click(screen.getByRole('button', { name: 'Lessons in Next' }));
    unmount();

    render(<DeliveryReleaseOutline deliveryId="d1" outline={outline} />);
    expect(['Done', 'Next', 'Later'].map(isOpen)).toEqual(['true', 'false', 'true']);
  });

  it('keeps every module closed when nothing is left to release', () => {
    const [plants] = releaseOutlineFixture.modules;
    render(
      <DeliveryReleaseOutline
        deliveryId="delivery-1"
        outline={{ modules: [{ ...plants, releasedCount: 0, releasableLessonCount: 0 }] }}
      />,
    );
    expect(screen.getByText('No lessons to release yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lessons in/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('confirms module unrelease for currently released eligible lessons', async () => {
    const user = userEvent.setup();
    const partialOutline: ReleaseOutlineResponse = {
      modules: [
        {
          ...releaseOutlineFixture.modules[0],
          lessons: [
            releaseOutlineFixture.modules[0].lessons[0],
            createReleaseLesson('second-released-lesson', 'Second lesson', {
              released: true,
              releasedAt: '2026-11-18T12:00:00.000Z',
            }),
            ...releaseOutlineFixture.modules[0].lessons.slice(2),
          ],
        },
      ],
    };
    mocks.unreleaseModule.mockResolvedValueOnce({
      succeeded: 1,
      failures: [new Error('failed')],
    });
    render(<DeliveryReleaseOutline deliveryId="delivery-1" outline={partialOutline} />);

    await user.click(screen.getByRole('button', { name: 'Unrelease module Plants and Energy' }));
    expect(screen.getByText('Unrelease 2 lessons in Plants and Energy?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm Unrelease module' }));
    await vi.waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith(
        expect.stringContaining('1 of 2 lessons unreleased; 1 failed.'),
        expect.anything(),
      );
    });
    expect(mocks.unreleaseModule).toHaveBeenCalledWith({
      deliveryId: 'delivery-1',
      lessonIds: ['released-lesson', 'second-released-lesson'],
    });
  });

  it('links lesson titles only when a lessonHref is provided', () => {
    const { unmount } = renderOutline();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    unmount();

    render(
      <MemoryRouter>
        <DeliveryReleaseOutline
          deliveryId="delivery-1"
          outline={releaseOutlineFixture}
          lessonHref={(lessonId) => `/lessons/${lessonId}`}
        />
      </MemoryRouter>,
    );
    const lessons = releaseOutlineFixture.modules.flatMap((module) => module.lessons);
    expect(screen.getAllByRole('link')).toHaveLength(lessons.length);
    expect(screen.getAllByRole('link')[0]).toHaveAttribute(
      'href',
      `/lessons/${lessons[0]?.id ?? ''}`,
    );
  });
});
