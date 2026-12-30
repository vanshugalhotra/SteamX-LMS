import {
  Controller,
  useWatch,
  type Control,
  type FieldErrors,
  type FieldValues,
  type Path,
  type UseFormRegister,
} from 'react-hook-form';
import { Lock } from 'lucide-react';
import {
  AsyncSelect,
  type AsyncOption,
  type AsyncSearchResult,
} from '@/components/ui/async-select';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { NewPasswordInput } from '@/components/ui/new-password-input';
import { PasswordInput } from '@/components/ui/password-input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

export interface FieldOption {
  value: string;
  label: string;
}

export interface FieldConfig<T extends FieldValues> {
  name: Path<T>;
  label: string;
  /** Short hint shown under the label. */
  help?: string;
  /** `new-password` sets someone's password: policy checklist and a Generate button. */
  type?:
    'text' | 'email' | 'tel' | 'password' | 'new-password' | 'select' | 'async-select' | 'textarea';
  placeholder?: string;
  maxLength?: number;
  rows?: number;
  required?: boolean;
  readOnly?: boolean;
  autoComplete?: string;
  autoCapitalize?: string;
  /** Turns typed letters into capitals. Plain text fields only. */
  uppercase?: boolean;
  /** Shows "12 / 120" under the field. Needs `maxLength`. Plain text fields only. */
  showCount?: boolean;
  /** Static options for `select`. */
  options?: FieldOption[];
  /** Search hook for `async-select`. `context` is the value of `dependsOn`. */
  useSearch?: (search: string, context: string) => AsyncSearchResult;
  /** Another field whose value the search depends on (e.g. 'schoolId'). */
  dependsOn?: Path<T>;
  /** Label for the current value before the user picks anything (edit forms). */
  initialLabel?: string;
  /** Column span from the sm breakpoint (6-column grid). Default 'full'. */
  width?: 'full' | 'half' | 'third';
}

// Full class names so Tailwind can see them.
const SPAN = {
  full: 'sm:col-span-6',
  half: 'sm:col-span-3',
  third: 'sm:col-span-2',
} as const;

interface AriaProps {
  id: string;
  'aria-invalid': boolean;
  'aria-describedby': string | undefined;
}

interface AsyncFieldProps<T extends FieldValues> {
  field: FieldConfig<T>;
  useSearch: (search: string, context: string) => AsyncSearchResult;
  control: Control<T>;
  disabled: boolean;
  aria: AriaProps;
  onSelectOption?: (option: AsyncOption) => void;
  onValueChange?: (value: string) => void;
}

/** Own component because useWatch is a hook and cannot be called inside the fields loop. */
function AsyncField<T extends FieldValues>({
  field,
  useSearch,
  control,
  disabled,
  aria,
  onSelectOption,
  onValueChange,
}: AsyncFieldProps<T>) {
  const watched: unknown = useWatch({ control, name: field.dependsOn ?? field.name });
  const context = field.dependsOn && typeof watched === 'string' ? watched : '';

  return (
    <Controller
      control={control}
      name={field.name}
      render={({ field: f }) => (
        <AsyncSelect
          {...aria}
          ref={f.ref}
          value={typeof f.value === 'string' ? f.value : ''}
          onChange={(value) => {
            f.onChange(value);
            onValueChange?.(value);
          }}
          onSelectOption={onSelectOption}
          useSearch={useSearch}
          searchContext={context}
          initialLabel={field.initialLabel}
          placeholder={field.placeholder}
          disabled={disabled}
        />
      )}
    />
  );
}

function CharacterCount<T extends FieldValues>({
  control,
  name,
  max,
}: {
  control: Control<T>;
  name: Path<T>;
  max: number;
}) {
  const value: unknown = useWatch({ control, name });
  const length = typeof value === 'string' ? value.length : 0;
  return (
    <p className="mt-1 text-right text-xs text-muted-foreground">
      {length} / {max}
    </p>
  );
}

/** Setting `value` moves the cursor to the end, so put it back where the user was typing. */
function uppercaseInput(input: HTMLInputElement) {
  const { selectionStart, selectionEnd } = input;
  input.value = input.value.toUpperCase();
  input.setSelectionRange(selectionStart, selectionEnd);
}

interface FormRendererProps<T extends FieldValues> {
  fields: FieldConfig<T>[];
  register: UseFormRegister<T>;
  control: Control<T>;
  errors: FieldErrors<T>;
  disabled?: boolean;
  onAsyncSelectOption?: (fieldName: Path<T>, option: AsyncOption) => void;
  /** The user picked or cleared an `async-select`. */
  onAsyncSelectChange?: (fieldName: Path<T>, value: string) => void;
}

export function FormRenderer<T extends FieldValues>({
  fields,
  register,
  control,
  errors,
  disabled,
  onAsyncSelectOption,
  onAsyncSelectChange,
}: FormRendererProps<T>) {
  const errorMap = errors as Record<string, { message?: unknown } | undefined>;

  return (
    <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-6">
      {fields.map((field) => {
        const message = errorMap[field.name]?.message;
        const isDisabled = Boolean(disabled) || Boolean(field.readOnly);

        return (
          <div key={field.name} className={SPAN[field.width ?? 'full']}>
            <FormField
              label={field.label}
              help={field.help}
              required={field.required}
              error={typeof message === 'string' ? message : undefined}
            >
              {(aria) => {
                if (field.type === 'async-select' && field.useSearch) {
                  return (
                    <AsyncField
                      field={field}
                      useSearch={field.useSearch}
                      control={control}
                      disabled={isDisabled}
                      aria={aria}
                      onSelectOption={(option) => onAsyncSelectOption?.(field.name, option)}
                      onValueChange={(value) => onAsyncSelectChange?.(field.name, value)}
                    />
                  );
                }
                if (field.type === 'select') {
                  return (
                    <Select
                      {...aria}
                      {...register(field.name)}
                      className="w-full"
                      disabled={isDisabled}
                    >
                      <option value="">{field.placeholder ?? 'Select'}</option>
                      {field.options?.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </Select>
                  );
                }
                if (field.type === 'textarea') {
                  return (
                    <Textarea
                      {...aria}
                      {...register(field.name)}
                      rows={field.rows ?? 4}
                      maxLength={field.maxLength}
                      placeholder={field.placeholder}
                      disabled={disabled}
                      readOnly={field.readOnly}
                    />
                  );
                }
                if (field.type === 'new-password') {
                  return (
                    <Controller
                      control={control}
                      name={field.name}
                      render={({ field: f }) => (
                        <NewPasswordInput
                          {...aria}
                          name={f.name}
                          ref={f.ref}
                          value={typeof f.value === 'string' ? f.value : ''}
                          onValueChange={f.onChange}
                          onBlur={f.onBlur}
                          placeholder={field.placeholder}
                          disabled={disabled}
                          allowGenerate
                        />
                      )}
                    />
                  );
                }
                if (field.type === 'password') {
                  return (
                    <PasswordInput
                      {...aria}
                      {...register(field.name)}
                      placeholder={field.placeholder}
                      maxLength={field.maxLength}
                      autoComplete={field.autoComplete ?? 'new-password'}
                      disabled={disabled}
                    />
                  );
                }
                const registration = register(field.name);
                return (
                  <>
                    <div className="relative">
                      <Input
                        {...aria}
                        className={cn(field.readOnly && 'pr-10')}
                        {...registration}
                        onChange={(event) => {
                          if (field.uppercase) uppercaseInput(event.currentTarget);
                          void registration.onChange(event);
                        }}
                        type={field.type ?? 'text'}
                        placeholder={field.placeholder}
                        maxLength={field.maxLength}
                        readOnly={field.readOnly}
                        autoComplete={field.autoComplete ?? 'off'}
                        autoCapitalize={field.uppercase ? 'characters' : field.autoCapitalize}
                        disabled={disabled}
                      />
                      {field.readOnly && (
                        <Lock
                          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-neutral-500"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    {field.showCount && field.maxLength && (
                      <CharacterCount control={control} name={field.name} max={field.maxLength} />
                    )}
                  </>
                );
              }}
            </FormField>
          </div>
        );
      })}
    </div>
  );
}
