/** Password input for setting a password: live policy checklist and an optional Generate button. */
import { Circle, CircleCheck, CircleX, WandSparkles } from 'lucide-react';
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
            disabled={disabled}
            onClick={() => {
              onValueChange(generatePassword());
            }}
          >
            <WandSparkles className="size-4" strokeWidth={1.75} aria-hidden="true" />
            Generate
          </Button>
        )}
      </div>
      <ul
        className="mt-2.5 grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2"
        aria-label="Requirements"
      >
        {PASSWORD_RULES.map((rule) => {
          const met = rule.test(value);
          // Red only once the field itself is marked wrong, not while the user is still typing.
          const failed = !met && value !== '' && Boolean(props['aria-invalid']);
          const Icon = met ? CircleCheck : failed ? CircleX : Circle;
          return (
            <li
              key={rule.id}
              className={cn(
                'flex items-center gap-1.5',
                met ? 'text-success' : failed ? 'text-danger-ink' : 'text-neutral-600',
              )}
            >
              <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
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
