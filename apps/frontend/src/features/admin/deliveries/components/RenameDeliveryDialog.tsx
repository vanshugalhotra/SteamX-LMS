import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Pencil } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { FormActions } from '@/components/form/FormActions';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import type { Delivery } from '@/features/deliveries/model/types';
import { setServerErrors } from '@/lib/server-errors';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import { DELIVERY_LABEL_MAX_LENGTH, deliveryFormSchema } from '../model/schemas';
import { useUpdateDeliveryLabel } from '../queries';

export function RenameDeliveryDialog({
  delivery,
  onClose,
}: {
  delivery: Delivery;
  onClose: () => void;
}) {
  const rename = useUpdateDeliveryLabel();
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    mode: 'onTouched',
    resolver: zodResolver(deliveryFormSchema.pick({ label: true })),
    defaultValues: { label: delivery.label },
  });
  const [formRef, focusFirstError] = useFocusFirstError<HTMLFormElement>(isSubmitting);

  const onSubmit = handleSubmit(async ({ label }) => {
    setFormError(null);
    try {
      await rename.mutateAsync({ id: delivery.id, body: { label } });
      toast.success('Delivery renamed');
      onClose();
    } catch (error) {
      if (setServerErrors(error, setError, ['label'], { DELIVERY_ALREADY_EXISTS: 'label' })) {
        focusFirstError();
      } else {
        setFormError({ error });
      }
    }
  });

  return (
    <Modal
      open
      size="sm"
      icon={Pencil}
      title="Rename delivery"
      description="Change the name shown for this delivery."
      locked={isSubmitting}
      onClose={onClose}
    >
      <form
        ref={formRef}
        noValidate
        onSubmit={(event) => {
          void onSubmit(event);
        }}
        className="space-y-5"
      >
        {formError && <ActionError failure={formError} />}
        <FormField label="Name" required error={errors.label?.message}>
          {(aria) => (
            <Input
              {...aria}
              {...register('label')}
              maxLength={DELIVERY_LABEL_MAX_LENGTH}
              autoFocus
              disabled={isSubmitting}
              placeholder="For example, Grade 5 Blue"
            />
          )}
        </FormField>
        <FormActions busy={isSubmitting} submitLabel="Save name" onCancel={onClose} />
      </form>
    </Modal>
  );
}
