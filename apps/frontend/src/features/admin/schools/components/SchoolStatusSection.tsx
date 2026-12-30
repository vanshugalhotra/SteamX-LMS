import { useId } from 'react';
import { cn } from '@/lib/utils';
import type { SchoolStatus } from '../model/types';

const STATUS_OPTIONS = [
  {
    value: 'ACTIVE',
    label: 'Active',
    description: 'Its teachers and students can sign in.',
    selectedClass: 'has-checked:border-success has-checked:bg-success-tint',
    accentClass: 'accent-success',
  },
  {
    value: 'INACTIVE',
    label: 'Inactive',
    description: 'Nobody from this school can sign in. Nothing is deleted.',
    selectedClass: 'has-checked:border-neutral-500 has-checked:bg-neutral-100',
    accentClass: 'accent-neutral-600',
  },
] satisfies {
  value: SchoolStatus;
  label: string;
  description: string;
  selectedClass: string;
  accentClass: string;
}[];

interface SchoolStatusSectionProps {
  value: SchoolStatus;
  onChange: (status: SchoolStatus) => void;
  disabled?: boolean;
}

/** Status control for the edit form. Saved together with the form's Save button. */
export function SchoolStatusSection({ value, onChange, disabled }: SchoolStatusSectionProps) {
  const id = useId();

  return (
    <fieldset disabled={disabled} className="mb-4 grid gap-3 sm:grid-cols-2">
      <legend className="sr-only">School status</legend>
      {STATUS_OPTIONS.map((option) => {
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
                {option.description}
              </span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
