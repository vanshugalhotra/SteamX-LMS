/** Confirms publishing or archiving a module. A failure stays in the dialog. */
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { useUpdateCourseModuleStatus } from '@/features/admin/modules/queries';
import { isReleasedToStudents } from '@/features/admin/modules/lessons/model/lesson-release';
import { plural } from '@/lib/plural';
import type { CourseOutlineModule } from '../model/types';

function publishDescription(module: CourseOutlineModule): string {
  const description =
    'This does not publish the lessons inside. Publish those separately. The course must be published first.';
  return module.status === 'DRAFT' ? `${description} It can’t go back to Draft.` : description;
}

function archiveDescription(module: CourseOutlineModule): string {
  const published = module.lessons.filter((lesson) => lesson.status === 'ACTIVE');
  if (published.length === 0) return 'You can publish the module again later.';
  // Counts lessons, not deliveries: one delivery can have several of these lessons.
  const released = published.filter(isReleasedToStudents).length;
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
      {failure && <ActionError failure={failure} />}
    </ConfirmDialog>
  );
}
