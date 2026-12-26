/** Release or Unrelease for one student lesson. Used in the Lessons tab and on the lesson page. */
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { toastError } from '@/lib/toast-error';
import type { ReleaseLesson } from '../model/types';
import { useReleaseDeliveryLesson, useUnreleaseDeliveryLesson } from '../queries';

interface LessonReleaseButtonProps {
  deliveryId: string;
  lesson: Pick<ReleaseLesson, 'id' | 'title' | 'audience' | 'released' | 'releasable'>;
  disabled: boolean;
}

export function LessonReleaseButton({ deliveryId, lesson, disabled }: LessonReleaseButtonProps) {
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

  return (
    <>
      {(lesson.released || lesson.releasable) && (
        <Button
          type="button"
          variant="secondary"
          className="rounded-full text-brand-navy"
          aria-label={`${lesson.released ? 'Unrelease' : 'Release'} ${lesson.title}`}
          disabled={disabled || releaseLesson.isPending || unreleaseLesson.isPending}
          onClick={() => {
            if (lesson.released) setConfirming(true);
            else void release();
          }}
        >
          {lesson.released ? 'Unrelease' : 'Release'}
        </Button>
      )}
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
