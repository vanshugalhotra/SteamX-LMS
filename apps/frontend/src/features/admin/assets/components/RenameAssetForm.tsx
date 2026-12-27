import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { FormRenderer, type FieldConfig } from '@/components/form/FormRenderer';
import { Button } from '@/components/ui/button';
import { ASSET_TITLE_MAX_LENGTH } from '../config/assets.config';

const schema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Enter a title')
    .max(ASSET_TITLE_MAX_LENGTH, `Use at most ${String(ASSET_TITLE_MAX_LENGTH)} characters`),
});
type Values = z.infer<typeof schema>;

const FIELDS: FieldConfig<Values>[] = [
  { name: 'title', label: 'Asset title', required: true, maxLength: ASSET_TITLE_MAX_LENGTH },
];

interface RenameAssetFormProps {
  initialTitle: string;
  pending: boolean;
  /** Resolves to an error message, or null when saved. */
  onSubmit: (title: string) => Promise<string | null>;
  onCancel: () => void;
}

export function RenameAssetForm({
  initialTitle,
  pending,
  onSubmit,
  onCancel,
}: RenameAssetFormProps) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { title: initialTitle } });

  const busy = pending || isSubmitting;

  useEffect(() => {
    setFocus('title');
  }, [setFocus]);

  const submit = handleSubmit(async ({ title }) => {
    // An untouched form must not overwrite a title that changed while it was open.
    if (!isDirty || title === initialTitle) {
      onCancel();
      return;
    }
    const message = await onSubmit(title);
    if (message) setError('title', { message });
  });

  return (
    <form
      noValidate
      onSubmit={(e) => {
        void submit(e);
      }}
    >
      <FormRenderer
        fields={FIELDS}
        register={register}
        control={control}
        errors={errors}
        disabled={busy}
      />
      <UnsavedChangesGuard when={isDirty && !isSubmitting} />
      <div className="flex gap-3">
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save title'}
        </Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
