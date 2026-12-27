import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { hasUnsavedChanges } from '@/lib/unsaved-changes';
import { useLogout } from './queries';

/**
 * Sign out that asks first when a form has unsaved changes. The question must come before the
 * request: afterwards the session is gone and the form can't be saved any more.
 * Render `dialog` next to the control that calls `signOut`.
 */
export function useSignOut() {
  const logout = useLogout();
  const [asking, setAsking] = useState(false);

  return {
    isPending: logout.isPending,
    signOut: () => {
      if (hasUnsavedChanges()) setAsking(true);
      else logout.mutate();
    },
    // In the body: sidebars hide themselves and keep the focus inside.
    dialog: createPortal(
      <ConfirmDialog
        open={asking}
        tone="danger"
        title="Sign out without saving?"
        description="If you sign out now, the changes you made on this page will be lost."
        confirmLabel="Sign out"
        cancelLabel="Keep editing"
        onConfirm={() => {
          setAsking(false);
          logout.mutate();
        }}
        onCancel={() => {
          setAsking(false);
        }}
      />,
      document.body,
    ),
  };
}
