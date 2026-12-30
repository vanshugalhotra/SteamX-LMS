import { useEffect, type RefObject } from 'react';

/** Opens and closes a native <dialog> as `open` changes. */
export function useNativeDialog(dialogRef: RefObject<HTMLDialogElement | null>, open: boolean) {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [dialogRef, open]);
}
