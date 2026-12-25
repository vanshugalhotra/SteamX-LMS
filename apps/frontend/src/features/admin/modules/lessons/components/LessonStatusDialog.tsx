/** Confirms publishing or archiving a lesson. A failure stays in the dialog. */
import { useState } from 'react';
import { toast } from 'sonner';
import { Alert } from '@/components/ui/alert';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import type { CourseOutlineLesson } from '@/features/admin/courses/model/types';
import { plural } from '@/lib/plural';
import { isReleasedToStudents } from '../model/lesson-release';
import { useUpdateLessonStatus } from '../queries';

function publishDescription(lesson: CourseOutlineLesson): string {
  return [
    lesson.audience === 'STUDENT'
      ? 'Students will see the lesson once a teacher releases it.'
      : 'Only teachers will see the lesson.',
    'Its module must be published first.',
    lesson.status === 'DRAFT' && 'It can’t go back to Draft.',
  ]
    .filter(Boolean)
    .join(' ');
}

function archiveDescription(lesson: CourseOutlineLesson): string {
  if (!isReleasedToStudents(lesson)) {
    return 'It can no longer be released. You can publish it again later.';
  }
  return `Released in ${plural(lesson.releaseCount, 'delivery', 'deliveries')}. Students there keep it until the subscription ends. It can’t be released to new deliveries. You can publish it again later.`;
}

interface LessonStatusDialogProps {
  lesson: CourseOutlineLesson;
  nextStatus: 'ACTIVE' | 'ARCHIVED';
  onClose: () => void;
}

export function LessonStatusDialog({ lesson, nextStatus, onClose }: LessonStatusDialogProps) {
  const updateStatus = useUpdateLessonStatus();
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const publishing = nextStatus === 'ACTIVE';

  const confirm = async () => {
    setFailure(null);
    try {
      await updateStatus.mutateAsync({ id: lesson.id, status: nextStatus });
    } catch (error) {
      setFailure({ error });
      return;
    }
    toast.success(publishing ? 'Lesson published' : 'Lesson archived');
    onClose();
  };

  return (
    <ConfirmDialog
      open
      tone={publishing ? 'default' : 'danger'}
      title={`${publishing ? 'Publish' : 'Archive'} “${lesson.title}”?`}
      description={publishing ? publishDescription(lesson) : archiveDescription(lesson)}
      confirmLabel={publishing ? 'Publish lesson' : 'Archive lesson'}
      pending={updateStatus.isPending}
      pendingLabel={publishing ? 'Publishing…' : 'Archiving…'}
      onConfirm={() => {
        void confirm();
      }}
      onCancel={() => {
        if (!updateStatus.isPending) onClose();
      }}
    >
      {publishing && lesson.blockCount === 0 && (
        <Alert variant="warning">This lesson is empty. There is nothing to show yet.</Alert>
      )}
      {!publishing && isReleasedToStudents(lesson) && (
        <Alert variant="warning">
          To hide it from students, ask teachers to unrelease it first. Once archived, it is no
          longer in their release list.
        </Alert>
      )}
      {failure && <ActionError failure={failure} className="mt-3" />}
    </ConfirmDialog>
  );
}
