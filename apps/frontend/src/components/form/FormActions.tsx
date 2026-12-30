import { Button } from '@/components/ui/button';

interface FormActionsProps {
  /** Says what the button does, e.g. "Create school" or "Save changes". */
  submitLabel: string;
  busy: boolean;
  busyLabel?: string;
  onCancel: () => void;
  /** Shows the "required fields" note on the left. */
  showRequiredNote?: boolean;
  submitDisabled?: boolean;
}

/**
 * Save bar for the bottom of a form. It sticks to the bottom of the screen so the main action is
 * always reachable on long forms. Render it as the last child inside the <form>.
 */
export function FormActions({
  submitLabel,
  busy,
  busyLabel = 'Saving…',
  onCancel,
  showRequiredNote = false,
  submitDisabled = false,
}: FormActionsProps) {
  return (
    <div className="sticky bottom-0 z-10 mt-3 -mb-3 flex [dialog_&]:mb-0 flex-wrap items-center gap-3 border-t border-border bg-white py-3">
      {showRequiredNote && (
        <p className="text-sm text-neutral-600">
          <span aria-hidden="true" className="text-danger">
            *
          </span>{' '}
          Required field
        </p>
      )}
      <div className="ml-auto flex gap-3 max-sm:w-full max-sm:*:flex-1">
        <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={busy} disabled={submitDisabled}>
          {busy ? busyLabel : submitLabel}
        </Button>
      </div>
    </div>
  );
}
