import { useEffect } from 'react';
import { NavigationType, useBlocker } from 'react-router';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

/**
 * Asks before unsaved input is lost: Cancel, links and Back get our dialog, refresh and closing
 * the tab get the browser's. Pass `isDirty && !isSubmitting` so a save that navigates is not
 * blocked. A page that just saved or deleted its record navigates with
 * `state: { discardChanges: true }`, since there is nothing left to save. Needs a data router (createBrowserRouter or createMemoryRouter).
 */
export function UnsavedChangesGuard({ when }: { when: boolean }) {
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
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [when]);

  return (
    <ConfirmDialog
      open={blocker.state === 'blocked'}
      tone="danger"
      title="Discard unsaved changes?"
      description="If you leave this page now, the changes you made will be lost."
      confirmLabel="Discard changes"
      cancelLabel="Keep editing"
      onConfirm={() => {
        if (blocker.state === 'blocked') blocker.proceed();
      }}
      onCancel={() => {
        if (blocker.state === 'blocked') blocker.reset();
      }}
    />
  );
}
