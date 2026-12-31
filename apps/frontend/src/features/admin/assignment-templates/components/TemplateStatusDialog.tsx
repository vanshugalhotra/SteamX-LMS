import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import type { AssignmentTemplateSummary } from '@/features/assignments/model/types';
import { usedInLabel } from '../model/template-display';

interface TemplateStatusDialogProps {
  /** The status to change to. The dialog is closed while this is null. */
  nextStatus: 'ACTIVE' | 'ARCHIVED' | null;
  /** Missing while a new template is not saved yet. */
  template?: AssignmentTemplateSummary;
  hasUnsavedChanges?: boolean;
  /**
   * Some question is unfinished, which would block reactivating an archived draft. Left out where
   * the questions are not loaded.
   */
  incomplete?: boolean;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Confirms activating, reactivating or archiving, from the list and from the editor. */
export function TemplateStatusDialog({
  nextStatus,
  template,
  hasUnsavedChanges = false,
  incomplete,
  pending,
  onConfirm,
  onCancel,
}: TemplateStatusDialogProps) {
  const name = template ? `“${template.title}”` : 'this assignment';
  const usedIn = template && usedInLabel(template);
  let reactivateNote = 'You can reactivate it later.';
  if (template?.status === 'DRAFT' && incomplete !== false) {
    reactivateNote = incomplete
      ? "It isn't finished, so it can't be reactivated as it is."
      : 'You can reactivate it later only if all its questions are finished.';
  }
  let action = 'Activate';
  let description =
    "Teachers will be able to copy this assignment. Check the questions and correct answers first. Later edits won't reach copies teachers have already made, and it can't go back to Draft.";
  if (nextStatus === 'ARCHIVED') {
    action = 'Archive';
    description = [
      usedIn && `${usedIn}.`,
      'Teachers can no longer copy it and it becomes read-only. Copies already made are not affected.',
      reactivateNote,
      hasUnsavedChanges && 'Your unsaved changes will be lost.',
    ]
      .filter(Boolean)
      .join(' ');
  } else if (template?.status === 'ARCHIVED') {
    action = 'Reactivate';
    description = 'Teachers will be able to copy this assignment again.';
  }

  return (
    <ConfirmDialog
      open={nextStatus !== null}
      tone={nextStatus === 'ARCHIVED' ? 'danger' : 'default'}
      title={`${action} ${name}?`}
      description={description}
      confirmLabel={action}
      pending={pending}
      pendingLabel="Updating…"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
