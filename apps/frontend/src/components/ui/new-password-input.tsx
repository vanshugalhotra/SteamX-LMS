/** Password input for setting a password: live policy checklist and an optional Generate button. */
import { Check, Circle, X } from 'lucide-react';
import type { ComponentProps } from 'react';
import { generatePassword, PASSWORD_RULES } from '@/lib/password-policy';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { PasswordInput } from './password-input';

type NewPasswordInputProps = Omit<ComponentProps<typeof PasswordInput>, 'value' | 'onChange'> & {
  value: string;
  onValueChange: (value: string) => void;
  /** Shown to staff setting someone else's password, not to users choosing their own. */
  allowGenerate?: boolean;
};

export function NewPasswordInput({
  value,
  onValueChange,
  allowGenerate = false,
  disabled,
  ...props
}: NewPasswordInputProps) {
  return (
    <div>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <PasswordInput
            {...props}
            value={value}
            onChange={(event) => {
              onValueChange(event.target.value);
            }}
            autoComplete="new-password"
            disabled={disabled}
          />
        </div>
        {allowGenerate && (
          <Button
            type="button"
            variant="secondary"
            className="h-auto"
            disabled={disabled}
            onClick={() => {
              onValueChange(generatePassword());
            }}
          >
            Generate
          </Button>
        )}
      </div>
      <ul className="mt-2 grid gap-1 text-xs sm:grid-cols-2" aria-label="Requirements">
        {PASSWORD_RULES.map((rule) => {
          const met = rule.test(value);
          // Nothing is wrong yet while the field is empty.
          const untouched = value === '';
          const Icon = untouched ? Circle : met ? Check : X;
          return (
            <li
              key={rule.id}
              className={cn(
                'flex items-center gap-1.5',
                untouched ? 'text-neutral-600' : met ? 'text-success' : 'text-danger',
              )}
            >
              <Icon className="size-3.5 shrink-0" aria-hidden="true" />
              <span>
                {rule.label}
                <span className="sr-only">{met ? ' (met)' : ' (not met)'}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
