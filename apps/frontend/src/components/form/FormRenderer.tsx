import {
  Controller,
  useWatch,
  type Control,
  type FieldErrors,
  type FieldValues,
  type Path,
  type UseFormRegister,
} from 'react-hook-form';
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
}

/** Own component because useWatch is a hook and cannot be called inside the fields loop. */
function AsyncField<T extends FieldValues>({
  field,
  useSearch,
  control,
  disabled,
  aria,
  onSelectOption,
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
          value={typeof f.value === 'string' ? f.value : ''}
          onChange={f.onChange}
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

interface FormRendererProps<T extends FieldValues> {
  fields: FieldConfig<T>[];
  register: UseFormRegister<T>;
  control: Control<T>;
  errors: FieldErrors<T>;
  disabled?: boolean;
  onAsyncSelectOption?: (fieldName: Path<T>, option: AsyncOption) => void;
}

export function FormRenderer<T extends FieldValues>({
  fields,
  register,
  control,
  errors,
  disabled,
  onAsyncSelectOption,
}: FormRendererProps<T>) {
  const errorMap = errors as Record<string, { message?: unknown } | undefined>;

  return (
    <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-6">
      {fields.map((field) => {
        const message = errorMap[field.name]?.message;
        const isDisabled = Boolean(disabled) || Boolean(field.readOnly);

        return (
          <div key={field.name} className={SPAN[field.width ?? 'full']}>
            <FormField
              label={field.required ? `${field.label} *` : field.label}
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
                      className={cn(field.readOnly && 'border-dashed bg-gray-50 text-gray-600')}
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
                          className="h-10.5"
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
                      className="h-10.5"
                      autoComplete={field.autoComplete ?? 'new-password'}
                      disabled={disabled}
                    />
                  );
                }
                return (
                  <Input
                    {...aria}
                    {...register(field.name)}
                    type={field.type ?? 'text'}
                    placeholder={field.placeholder}
                    maxLength={field.maxLength}
                    readOnly={field.readOnly}
                    className={cn(
                      'h-10.5',
                      field.readOnly && 'border-dashed bg-gray-50 text-gray-600',
                    )}
                    autoComplete={field.autoComplete ?? 'off'}
                    autoCapitalize={field.autoCapitalize}
                    disabled={disabled}
                  />
                );
              }}
            </FormField>
          </div>
        );
      })}
    </div>
  );
}
