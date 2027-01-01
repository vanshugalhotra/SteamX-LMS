/**
 * Marks one lesson as taught to the class, then shows the date with a way to undo it.
 * Used in the Lessons tab and on the lesson page.
 */
import { useState } from 'react';
import { CircleCheck, Presentation } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { formatDate } from '@/lib/date-helper';
import { toastError } from '@/lib/toast-error';
import type { ReleaseLesson } from '../model/types';
import { useSetLessonTaught } from '../queries';

interface LessonTaughtControlProps {
  deliveryId: string;
  lesson: Pick<ReleaseLesson, 'id' | 'title' | 'taughtAt'>;
  disabled: boolean;
}

export function LessonTaughtControl({ deliveryId, lesson, disabled }: LessonTaughtControlProps) {
  const [confirmingUndo, setConfirmingUndo] = useState(false);
  const setTaught = useSetLessonTaught();
  const taughtDate = lesson.taughtAt ? formatDate(lesson.taughtAt) : null;

  const markTaught = async () => {
    try {
      await setTaught.mutateAsync({ deliveryId, lessonId: lesson.id, taught: true });
      toast.success(`${lesson.title} marked as taught`);
    } catch (error) {
      toastError(error);
    }
  };

  const undoTaught = async () => {
    try {
      await setTaught.mutateAsync({ deliveryId, lessonId: lesson.id, taught: false });
      toast.success(`${lesson.title} is no longer marked as taught`);
    } catch (error) {
      toastError(error);
    } finally {
      setConfirmingUndo(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {taughtDate && (
        <p className="flex items-center gap-2 text-success-ink">
          <CircleCheck className="size-5 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span className="whitespace-nowrap">
            <span className="block text-sm leading-tight font-semibold">Taught</span>{' '}
            <span className="block text-xs">{taughtDate}</span>
          </span>
        </p>
      )}
      {/* One button for both states, so the keyboard focus stays on it after a change. */}
      <Button
        type="button"
        size="sm"
        variant={taughtDate ? 'ghost' : 'secondary'}
        aria-label={`${taughtDate ? 'Undo taught' : 'Mark as taught'}: ${lesson.title}`}
        disabled={disabled}
        loading={setTaught.isPending}
        onClick={() => {
          // The date is shared by all teachers of the delivery and can't be restored, so undo asks first.
          if (taughtDate) setConfirmingUndo(true);
          else void markTaught();
        }}
      >
        {!taughtDate && !setTaught.isPending && <Presentation aria-hidden="true" />}
        {taughtDate ? 'Undo' : 'Mark as taught'}
      </Button>
      <ConfirmDialog
        open={confirmingUndo}
        title={`Mark ${lesson.title} as not taught?`}
        description={`The taught date${taughtDate ? `, ${taughtDate},` : ''} is removed for every teacher of this delivery. If you mark it again, it gets that day's date. Nothing changes for students.`}
        confirmLabel="Mark as not taught"
        pending={setTaught.isPending}
        pendingLabel="Saving…"
        onConfirm={() => {
          void undoTaught();
        }}
        onCancel={() => {
          setConfirmingUndo(false);
        }}
      />
    </div>
  );
}
