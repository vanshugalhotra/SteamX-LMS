/**
 * Whether a form on the page has unsaved changes, for actions outside the form that can't rely on
 * a navigation blocker, such as sign out. UnsavedChangesGuard keeps this up to date.
 */
let formsWithChanges = 0;

/** Returns the function that takes the mark away again. */
export function markUnsavedChanges() {
  formsWithChanges += 1;
  return () => {
    formsWithChanges -= 1;
  };
}

export function hasUnsavedChanges() {
  return formsWithChanges > 0;
}
