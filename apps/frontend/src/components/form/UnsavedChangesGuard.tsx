import { useEffect, useState } from 'react';
import { NavigationType, useBlocker } from 'react-router';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { markUnsavedChanges } from '@/lib/unsaved-changes';

/**
 * Asks before unsaved input is lost: Cancel, links and Back get our dialog, refresh and closing
 * the tab get the browser's, and sign out asks by itself (useSignOut). Pass `isDirty && !isSubmitting` so a save that navigates is not
 * blocked. A page that just saved or deleted its record navigates with
 * `state: { discardChanges: true }`, since there is nothing left to save. Needs a data router (createBrowserRouter or createMemoryRouter).
 */
export function UnsavedChangesGuard({
  when,
  onSave,
  title = 'Discard unsaved changes?',
  description = 'If you leave this page now, the changes you made will be lost.',
  confirmLabel = 'Discard changes',
  cancelLabel = 'Keep editing',
}: {
  when: boolean;
  /**
   * Adds "Save and leave". Resolve to false when saving failed: the user stays, and the page shows
   * the error.
   */
  onSave?: () => Promise<boolean>;
  title?: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}) {
  const [saving, setSaving] = useState(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation, historyAction }) =>
      when &&
      currentLocation.pathname !== nextLocation.pathname &&
      // Back and Forward replay old state, so the flag only counts for a new navigation.
      (historyAction === NavigationType.Pop ||
        !(nextLocation.state as { discardChanges?: boolean } | null)?.discardChanges),
  );

  useEffect(() => {
    if (!when) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    const unmark = markUnsavedChanges();
    return () => {
      unmark();
      window.removeEventListener('beforeunload', warn);
    };
  }, [when]);

  const saveAndLeave = async (save: () => Promise<boolean>) => {
    if (blocker.state !== 'blocked') return;
    setSaving(true);
    const saved = await save();
    setSaving(false);
    if (saved) blocker.proceed();
    else blocker.reset();
  };

  return (
    <ConfirmDialog
      open={blocker.state === 'blocked'}
      tone="danger"
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      cancelLabel={cancelLabel}
      pending={saving}
      pendingLabel="Saving…"
      extraAction={
        onSave &&
        !saving && (
          <Button type="button" onClick={() => void saveAndLeave(onSave)}>
            Save and leave
          </Button>
        )
      }
      onConfirm={() => {
        if (blocker.state === 'blocked') blocker.proceed();
      }}
      onCancel={() => {
        if (blocker.state === 'blocked') blocker.reset();
      }}
    />
  );
}
