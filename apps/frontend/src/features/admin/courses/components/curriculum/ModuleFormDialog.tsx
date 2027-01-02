import { useId, useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { COURSE_MODULE_TITLE_MAX_LENGTH } from '@/features/admin/modules/config/modules.config';
import type { CourseOutlineModule } from '../../model/types';

interface ModuleFormDialogProps {
  module: CourseOutlineModule | null;
  pending: boolean;
  onSave: (title: string) => Promise<void>;
  onClose: () => void;
}

export function ModuleFormDialog({ module, pending, onSave, onClose }: ModuleFormDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formId = useId();
  const titleRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(module?.title ?? '');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<ActionFailure | null>(null);
  // A second click can arrive before `pending` disables the button, and would add a duplicate.
  const submitting = useRef(false);
  const isEditing = module !== null;

  const close = () => {
    dialogRef.current?.close();
  };

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current) return;
    const normalizedTitle = title.trim();
    if (!normalizedTitle) {
      setTitleError('Enter a module title.');
      // Screen readers read the error with the field.
      titleRef.current?.focus();
      return;
    }

    setTitleError(null);
    setSubmitError(null);
    submitting.current = true;
    try {
      await onSave(normalizedTitle);
      close();
    } catch (error) {
      setSubmitError({ error });
    } finally {
      submitting.current = false;
    }
  };

  return (
    <Modal
      open
      dialogRef={dialogRef}
      size="sm"
      icon={Layers}
      title={isEditing ? 'Edit module' : 'Add module'}
      description={
        isEditing
          ? undefined
          : 'New modules start as drafts and can be published when they are ready. A module can’t be moved to another course later.'
      }
      locked={pending}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="secondary" disabled={pending} onClick={close}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={pending}>
            {pending ? 'Saving…' : isEditing ? 'Save changes' : 'Add module'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={(event) => void submit(event)} noValidate>
        {submitError && <ActionError failure={submitError} className="mb-4" />}
        <FormField label="Title" required error={titleError ?? undefined}>
          {(aria) => (
            <>
              <Input
                {...aria}
                ref={titleRef}
                value={title}
                maxLength={COURSE_MODULE_TITLE_MAX_LENGTH}
                autoComplete="off"
                autoFocus
                placeholder="e.g. Robot Design and Sensors"
                disabled={pending}
                onChange={(event) => {
                  setTitle(event.target.value);
                  setTitleError(null);
                  setSubmitError(null);
                }}
              />
              <p className="mt-1 text-right text-xs text-neutral-600">
                {title.length} / {COURSE_MODULE_TITLE_MAX_LENGTH}
              </p>
            </>
          )}
        </FormField>
      </form>
    </Modal>
  );
}
