/** Confirms publishing or archiving a course. A failure stays in the dialog. */
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import type { Course } from '../model/types';
import {
  getCourseStatusActionLabel,
  getCourseStatusConfirmationDescription,
  getCourseStatusConfirmationTitle,
  type CourseStatusTransition,
} from '../model/status-transitions';
import { useUpdateCourseStatus } from '../queries';
import { CourseArchiveImpact } from './CourseArchiveImpact';

interface CourseStatusDialogProps {
  course: Pick<Course, 'id' | 'title' | 'status'>;
  nextStatus: CourseStatusTransition;
  onClose: () => void;
}

export function CourseStatusDialog({ course, nextStatus, onClose }: CourseStatusDialogProps) {
  const updateStatus = useUpdateCourseStatus();
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const archiving = nextStatus === 'ARCHIVED';

  const confirm = async () => {
    setFailure(null);
    try {
      await updateStatus.mutateAsync({ id: course.id, status: nextStatus });
    } catch (error) {
      setFailure({ error });
      return;
    }
    toast.success(archiving ? 'Course archived' : 'Course published');
    onClose();
  };

  return (
    <ConfirmDialog
      open
      tone={archiving ? 'danger' : 'default'}
      title={getCourseStatusConfirmationTitle(course.title, nextStatus, course.status)}
      description={getCourseStatusConfirmationDescription(nextStatus, course.status)}
      confirmLabel={getCourseStatusActionLabel(nextStatus, course.status)}
      pending={updateStatus.isPending}
      pendingLabel="Updating…"
      onConfirm={() => {
        void confirm();
      }}
      onCancel={() => {
        if (!updateStatus.isPending) onClose();
      }}
    >
      {archiving && <CourseArchiveImpact courseId={course.id} />}
      {failure && <ActionError failure={failure} className="mt-3" />}
    </ConfirmDialog>
  );
}
