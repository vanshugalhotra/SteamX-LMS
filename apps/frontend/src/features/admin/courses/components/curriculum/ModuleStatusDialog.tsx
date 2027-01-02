/** Confirms publishing or archiving a module. A failure stays in the dialog. */
import { useState } from 'react';
import { toast } from 'sonner';
import { Alert } from '@/components/ui/alert';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { useUpdateCourseModuleStatus } from '@/features/admin/modules/queries';
import { isReleasedToStudents } from '@/features/admin/modules/lessons/model/lesson-release';
import { plural } from '@/lib/plural';
import type { CourseOutlineModule } from '../../model/types';

function publishDescription(module: CourseOutlineModule): string {
  const description =
    'This does not publish the lessons inside. Publish those separately. The course must be published first.';
  return module.status === 'DRAFT' ? `${description} It can’t go back to Draft.` : description;
}

/** Published lessons that students can open. Counts lessons, not deliveries. */
function countReleased(module: CourseOutlineModule): number {
  return module.lessons.filter(
    (lesson) => lesson.status === 'ACTIVE' && isReleasedToStudents(lesson),
  ).length;
}

function archiveDescription(module: CourseOutlineModule): string {
  const published = module.lessons.filter((lesson) => lesson.status === 'ACTIVE');
  if (published.length === 0) return 'You can publish the module again later.';
  const released = countReleased(module);
  return [
    `${plural(published.length, 'published lesson')} will be archived too.`,
    released > 0 &&
      `${plural(released, 'of them is', 'of them are')} released, and students keep access.`,
    'You can publish the module again later, but then its lessons need publishing again as well.',
  ]
    .filter(Boolean)
    .join(' ');
}

interface ModuleStatusDialogProps {
  module: CourseOutlineModule;
  nextStatus: 'ACTIVE' | 'ARCHIVED';
  onClose: () => void;
}

export function ModuleStatusDialog({ module, nextStatus, onClose }: ModuleStatusDialogProps) {
  const updateStatus = useUpdateCourseModuleStatus();
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const publishing = nextStatus === 'ACTIVE';
  const releasedCount = countReleased(module);

  const confirm = async () => {
    setFailure(null);
    try {
      await updateStatus.mutateAsync({ id: module.id, status: nextStatus });
    } catch (error) {
      setFailure({ error });
      return;
    }
    toast.success(publishing ? 'Module published' : 'Module archived');
    onClose();
  };

  return (
    <ConfirmDialog
      open
      tone={publishing ? 'default' : 'danger'}
      title={`${publishing ? 'Publish' : 'Archive'} “${module.title}”?`}
      description={publishing ? publishDescription(module) : archiveDescription(module)}
      confirmLabel={publishing ? 'Publish module' : 'Archive module'}
      pending={updateStatus.isPending}
      pendingLabel={publishing ? 'Publishing…' : 'Archiving…'}
      onConfirm={() => {
        void confirm();
      }}
      onCancel={() => {
        if (!updateStatus.isPending) onClose();
      }}
    >
      {!publishing && releasedCount > 0 && (
        <Alert variant="warning">
          To hide these lessons from students, ask teachers to unrelease them first. Once archived,
          they are no longer in the teachers’ release list.
        </Alert>
      )}
      {failure && <ActionError failure={failure} className="mt-3" />}
    </ConfirmDialog>
  );
}
