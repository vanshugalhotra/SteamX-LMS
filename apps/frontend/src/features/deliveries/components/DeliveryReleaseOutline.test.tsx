import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReleaseOutlineResponse } from '../model/types';
import { createReleaseLesson, releaseOutlineFixture } from '@/test/fixtures/release-outline';
import { formatDate } from '@/lib/date-helper';

const mocks = vi.hoisted(() => ({
  releaseLesson: vi.fn(),
  unreleaseLesson: vi.fn(),
  unreleaseModule: vi.fn(),
  releaseModule: vi.fn(),
  setTaught: vi.fn(),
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
  useSetLessonTaught: () => ({ mutateAsync: mocks.setTaught, isPending: false }),
}));

import { DeliveryReleaseOutline } from './DeliveryReleaseOutline';

const colors = { sky: 'bg-teal-200', bar: 'bg-teal-500' };

function renderOutline(releaseDisabled = false) {
  return render(
    <DeliveryReleaseOutline
      deliveryId="delivery-1"
      outline={releaseOutlineFixture}
      colors={colors}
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
    await user.click(screen.getByRole('switch', { name: 'What plants need released to students' }));
    expect(mocks.releaseLesson).toHaveBeenCalledWith({
      deliveryId: 'delivery-1',
      lessonId: 'unreleased-lesson',
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('What plants need released');

    await user.click(
      screen.getByRole('switch', { name: 'How plants make food released to students' }),
    );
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
    await user.click(screen.getByRole('switch', { name: 'What plants need released to students' }));
    expect(mocks.toastError).toHaveBeenCalledOnce();

    await user.click(screen.getByRole('button', { name: 'Release 1 lesson in Plants and Energy' }));
    expect(mocks.releaseModule).toHaveBeenCalledWith({
      deliveryId: 'delivery-1',
      moduleId: 'module-1',
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('1 lesson released');
  });

  it('marks any lesson as taught, also a teacher-only one, and undoes it', async () => {
    const user = userEvent.setup();
    mocks.setTaught.mockReset().mockResolvedValue(undefined);
    const [module] = releaseOutlineFixture.modules;
    const taughtAt = '2026-12-02T12:00:00.000Z';
    render(
      <DeliveryReleaseOutline
        deliveryId="delivery-1"
        outline={{
          modules: [
            {
              ...module,
              taughtCount: 1,
              lessons: module.lessons.map((lesson) =>
                lesson.id === 'unreleased-lesson' ? { ...lesson, taughtAt } : lesson,
              ),
            },
          ],
        }}
        colors={colors}
      />,
    );

    expect(screen.getByText('1 of 4 lessons taught')).toBeInTheDocument();
    expect(screen.getByText(formatDate(taughtAt))).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mark as taught: Teacher lab notes' }));
    expect(mocks.setTaught).toHaveBeenLastCalledWith({
      deliveryId: 'delivery-1',
      lessonId: 'teacher-lesson',
      taught: true,
    });
    await user.click(screen.getByRole('button', { name: 'Undo taught: What plants need' }));
    expect(mocks.setTaught).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: 'Confirm Mark as not taught' }));
    expect(mocks.setTaught).toHaveBeenLastCalledWith({
      deliveryId: 'delivery-1',
      lessonId: 'unreleased-lesson',
      taught: false,
    });
  });

  it('disables release and unrelease while blocked or working', async () => {
    const user = userEvent.setup();
    const { unmount } = renderOutline(true);
    const expectAllDisabled = () => {
      expect(screen.getByRole('button', { name: /^Release 1 lesson/ })).toBeDisabled();
      const switches = screen.getAllByRole('switch');
      expect(switches).toHaveLength(3);
      for (const control of switches) expect(control).toHaveAttribute('aria-disabled', 'true');
    };
    expectAllDisabled();
    for (const button of screen.getAllByRole('button', { name: /^Mark as taught/ })) {
      expect(button).toBeDisabled();
    }
    unmount();

    mocks.releaseModulePending = true;
    renderOutline();
    expectAllDisabled();
    await user.click(screen.getByRole('button', { name: 'Actions for Plants and Energy' }));
    expect(await screen.findByRole('menuitem', { name: 'Unrelease module' })).toHaveAttribute(
      'aria-disabled',
      'true',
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
    render(
      <DeliveryReleaseOutline deliveryId="delivery-1" outline={partialOutline} colors={colors} />,
    );

    await user.click(screen.getByRole('button', { name: 'Actions for Plants and Energy' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Unrelease module' }));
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
});
