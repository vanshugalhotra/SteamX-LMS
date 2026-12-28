import { useId, type ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';

interface ControlProps {
  id: string;
  'aria-invalid': boolean;
  'aria-describedby': string | undefined;
}

interface FormFieldProps {
  label: string;
  /** Short hint under the label, e.g. the expected format. */
  help?: string;
  /** Adds a red asterisk (and the word "required" for screen readers). */
  required?: boolean;
  error?: string | undefined;
  /** Spread the given props onto the input so label, help and error are wired for a11y. */
  children: (control: ControlProps) => ReactNode;
}

export function FormField({ label, help, required = false, error, children }: FormFieldProps) {
  const id = useId();
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy = [help && helpId, error && errorId].filter(Boolean).join(' ');

  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-neutral-800">
        <span id={`${id}-label`}>{label}</span>
        {required && (
          <>
            {' '}
            <span aria-hidden="true" className="text-danger">
              *
            </span>
            <span className="sr-only">(required)</span>
          </>
        )}
      </label>
      {help && (
        <p id={helpId} className="-mt-0.5 mb-2 text-sm text-muted-foreground">
          {help}
        </p>
      )}
      {children({
        id,
        'aria-invalid': Boolean(error),
        'aria-describedby': describedBy || undefined,
      })}
      {error && (
        <p id={errorId} className="mt-1 flex items-start gap-1.5 text-sm text-danger-ink">
          <CircleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}
