/** Checkbox and radio: native inputs (accessible by default) in a 44px-tall clickable row. */
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

type ChoiceProps = Omit<ComponentProps<'input'>, 'type'> & {
  label: ReactNode;
  description?: string;
  /** Keep the label for screen readers only, e.g. a row checkbox in a table. */
  hideLabel?: boolean;
};

function ChoiceInput({
  type,
  label,
  description,
  hideLabel = false,
  className,
  ...props
}: ChoiceProps & { type: 'checkbox' | 'radio' }) {
  return (
    <label
      className={cn(
        'inline-flex min-h-11 cursor-pointer items-start gap-3 py-2.5 text-sm text-neutral-800',
        'has-disabled:cursor-not-allowed has-disabled:text-neutral-500',
        className,
      )}
    >
      <input
        type={type}
        className="mt-0.5 size-4 shrink-0 cursor-[inherit] accent-primary outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        {...props}
      />
      <span className={cn(hideLabel && 'sr-only')}>
        {label}
        {description && <span className="block text-neutral-500">{description}</span>}
      </span>
    </label>
  );
}

export function Checkbox({
  indeterminate = false,
  ...props
}: ChoiceProps & { indeterminate?: boolean }) {
  return (
    <ChoiceInput
      type="checkbox"
      ref={(input) => {
        if (input) input.indeterminate = indeterminate;
      }}
      {...props}
    />
  );
}

export function Radio(props: ChoiceProps) {
  return <ChoiceInput type="radio" {...props} />;
}
