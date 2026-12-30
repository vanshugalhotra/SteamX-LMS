import { useId } from 'react';
import { cn } from '@/lib/utils';

type Status = 'ACTIVE' | 'INACTIVE';

const OPTIONS = [
  {
    value: 'ACTIVE',
    label: 'Active',
    selectedClass: 'has-checked:border-success has-checked:bg-success-tint',
    accentClass: 'accent-success',
  },
  {
    value: 'INACTIVE',
    label: 'Inactive',
    selectedClass: 'has-checked:border-neutral-500 has-checked:bg-neutral-100',
    accentClass: 'accent-neutral-600',
  },
] satisfies { value: Status; label: string; selectedClass: string; accentClass: string }[];

interface StatusChoiceProps {
  label: string;
  /** Keep the label for screen readers only, when the section title already says it. */
  hideLabel?: boolean;
  /** What each status means for this record. */
  descriptions: Record<Status, string>;
  value: Status;
  onChange: (status: Status) => void;
  disabled?: boolean;
}

/** Active or inactive, as two cards that say what each one does. */
export function StatusChoice({
  label,
  hideLabel = false,
  descriptions,
  value,
  onChange,
  disabled,
}: StatusChoiceProps) {
  const id = useId();

  return (
    <fieldset role="radiogroup" disabled={disabled} className="mb-5">
      <legend className={cn('text-sm font-medium text-neutral-800', hideLabel && 'sr-only')}>
        {label}
      </legend>
      <div className={cn('grid gap-3 sm:grid-cols-2', !hideLabel && 'mt-1.5')}>
        {OPTIONS.map((option) => {
          const optionId = `${id}-${option.value}`;
          return (
            <label
              key={option.value}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-lg border border-border p-4 transition-colors hover:border-neutral-400 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-disabled:cursor-not-allowed has-disabled:opacity-60 motion-reduce:transition-none',
                option.selectedClass,
              )}
            >
              <input
                type="radio"
                name={id}
                value={option.value}
                checked={value === option.value}
                onChange={() => {
                  onChange(option.value);
                }}
                aria-labelledby={`${optionId}-label`}
                aria-describedby={`${optionId}-description`}
                className={cn(
                  'mt-0.5 size-4 shrink-0 cursor-[inherit] outline-none',
                  option.accentClass,
                )}
              />
              <span className="min-w-0">
                <span
                  id={`${optionId}-label`}
                  className="block text-sm font-semibold text-neutral-900"
                >
                  {option.label}
                </span>
                <span
                  id={`${optionId}-description`}
                  className="mt-0.5 block text-xs text-neutral-600"
                >
                  {descriptions[option.value]}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
