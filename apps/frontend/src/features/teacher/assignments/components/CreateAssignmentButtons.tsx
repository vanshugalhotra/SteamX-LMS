import { Button } from '@/components/ui/button';

/** Enter saves a draft: publishing always takes a click on its own button. */
export function CreateAssignmentButtons({
  saving,
  onCancel,
  onPublish,
}: {
  saving: boolean;
  onCancel: () => void;
  onPublish: () => void;
}) {
  return (
    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
      <Button type="button" variant="secondary" disabled={saving} onClick={onCancel}>
        Cancel
      </Button>
      <Button type="submit" variant="secondary" disabled={saving}>
        Save as draft
      </Button>
      <Button type="button" variant="brand" disabled={saving} onClick={onPublish}>
        {saving ? 'Saving…' : 'Create and publish'}
      </Button>
    </div>
  );
}
