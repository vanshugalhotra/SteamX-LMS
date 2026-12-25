import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { plural } from '@/lib/plural';
import type { LessonAudience } from '../model/types';

interface LessonAudienceDialogProps {
  title: string;
  releaseCount: number;
  nextAudience: LessonAudience;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Shown only when the change affects students at once; see audienceChangeAffectsStudents. */
export function LessonAudienceDialog({
  title,
  releaseCount,
  nextAudience,
  onConfirm,
  onCancel,
}: LessonAudienceDialogProps) {
  const hiding = nextAudience === 'TEACHER_ONLY';
  const released = `Released in ${plural(releaseCount, 'delivery', 'deliveries')}.`;
  return (
    <ConfirmDialog
      open
      tone={hiding ? 'danger' : 'default'}
      title={hiding ? `Make “${title}” teachers only?` : `Show “${title}” to students?`}
      description={
        hiding
          ? `${released} Students will lose access right away.`
          : `${released} Students there will see it right away, without a new release.`
      }
      confirmLabel={hiding ? 'Make teachers only' : 'Show to students'}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
