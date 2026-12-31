import { Button } from '@/components/ui/button';
import type { ActionFailure } from '@/components/ui/error-state';
import { AssignmentSaveBar } from '@/features/assignments/components/AssignmentEditorLayout';

/** Enter saves a draft: publishing always takes a click on its own button. */
export function CreateAssignmentButtons({
  error,
  saving,
  onCancel,
  onPublish,
}: {
  error: ActionFailure | null;
  saving: boolean;
  onCancel: () => void;
  onPublish: () => void;
}) {
  return (
    <AssignmentSaveBar error={error}>
      <Button type="button" variant="secondary" disabled={saving} onClick={onCancel}>
        Cancel
      </Button>
      <Button type="submit" variant="secondary" disabled={saving}>
        Save as draft
      </Button>
      <Button type="button" disabled={saving} onClick={onPublish}>
        {saving ? 'Saving…' : 'Create and publish'}
      </Button>
    </AssignmentSaveBar>
  );
}
