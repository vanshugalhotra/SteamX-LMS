import { useId, useRef } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Pencil } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormRenderer, type FieldConfig } from '@/components/form/FormRenderer';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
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
  {
    name: 'title',
    label: 'Asset title',
    required: true,
    maxLength: ASSET_TITLE_MAX_LENGTH,
    showCount: true,
  },
];

interface RenameAssetDialogProps {
  initialTitle: string;
  pending: boolean;
  /** Resolves to an error message, or null when saved. */
  onSubmit: (title: string) => Promise<string | null>;
  onClose: () => void;
}

/** Mount it only while open, so it always starts from the current title. */
export function RenameAssetDialog({
  initialTitle,
  pending,
  onSubmit,
  onClose,
}: RenameAssetDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formId = useId();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { title: initialTitle } });
  const busy = pending || isSubmitting;

  const close = () => {
    dialogRef.current?.close();
  };

  const save = async ({ title }: Values) => {
    // An untouched form must not overwrite a title that changed while it was open.
    if (!isDirty || title === initialTitle) {
      close();
      return;
    }
    const message = await onSubmit(title);
    if (message) setError('title', { message });
    else close();
  };

  return (
    <Modal
      open
      dialogRef={dialogRef}
      size="sm"
      icon={Pencil}
      title="Rename asset"
      description="Only the title in the library changes. The file stays the same."
      locked={busy}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="secondary" disabled={busy} onClick={close}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={busy}>
            {busy ? 'Saving…' : 'Save title'}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          void handleSubmit(save)(event);
        }}
      >
        <FormRenderer
          fields={FIELDS}
          register={register}
          control={control}
          errors={errors}
          disabled={busy}
        />
      </form>
    </Modal>
  );
}
