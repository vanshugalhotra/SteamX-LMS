/** Release or Unrelease for one student lesson. Used in the Lessons tab and on the lesson page. */
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Switch } from '@/components/ui/switch';
import { toastError } from '@/lib/toast-error';
import type { ReleaseLesson } from '../model/types';
import { useReleaseDeliveryLesson, useUnreleaseDeliveryLesson } from '../queries';

interface LessonReleaseButtonProps {
  deliveryId: string;
  lesson: Pick<ReleaseLesson, 'id' | 'title' | 'audience' | 'released' | 'releasable'>;
  disabled: boolean;
  /** For a list of lessons, where many buttons would be too loud. */
  asSwitch?: boolean;
}

export function LessonReleaseButton({
  deliveryId,
  lesson,
  disabled,
  asSwitch = false,
}: LessonReleaseButtonProps) {
  const [confirming, setConfirming] = useState(false);
  const releaseLesson = useReleaseDeliveryLesson();
  const unreleaseLesson = useUnreleaseDeliveryLesson();

  const release = async () => {
    try {
      await releaseLesson.mutateAsync({ deliveryId, lessonId: lesson.id });
      toast.success(`${lesson.title} released`);
    } catch (error) {
      toastError(error);
    }
  };

  const unrelease = async () => {
    try {
      await unreleaseLesson.mutateAsync({ deliveryId, lessonId: lesson.id });
      toast.success(`${lesson.title} unreleased`);
    } catch (error) {
      toastError(error);
    } finally {
      setConfirming(false);
    }
  };

  if (lesson.audience === 'TEACHER_ONLY') return null;

  const changeRelease = () => {
    // Unreleasing takes something away from students, so it asks first.
    if (lesson.released) setConfirming(true);
    else void release();
  };
  const controlDisabled = disabled || releaseLesson.isPending || unreleaseLesson.isPending;

  return (
    <>
      {(lesson.released || lesson.releasable) &&
        (asSwitch ? (
          <Switch
            label=""
            aria-label={`${lesson.title} released to students`}
            checked={lesson.released}
            disabled={controlDisabled}
            onCheckedChange={changeRelease}
          />
        ) : (
          <Button
            type="button"
            variant="secondary"
            aria-label={`${lesson.released ? 'Unrelease' : 'Release'} ${lesson.title}`}
            disabled={controlDisabled}
            onClick={changeRelease}
          >
            {lesson.released ? 'Unrelease' : 'Release'}
          </Button>
        ))}
      <ConfirmDialog
        open={confirming}
        tone="danger"
        title={`Unrelease ${lesson.title}?`}
        description="Students lose this lesson, and its assignments and grades, until you release it again. Their work is kept."
        confirmLabel="Unrelease"
        pending={unreleaseLesson.isPending}
        pendingLabel="Unreleasing…"
        onConfirm={() => {
          void unrelease();
        }}
        onCancel={() => {
          setConfirming(false);
        }}
      />
    </>
  );
}
