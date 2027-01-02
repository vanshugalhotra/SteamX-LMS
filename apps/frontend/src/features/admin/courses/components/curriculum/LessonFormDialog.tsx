import { useId, useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Modal } from '@/components/ui/modal';
import type { CourseOutlineLesson } from '../../model/types';
import type { LessonAudience } from '@/features/admin/modules/lessons/model/types';
import { LessonAudienceDialog } from '@/features/admin/modules/lessons/components/LessonAudienceDialog';
import { audienceChangeAffectsStudents } from '@/features/admin/modules/lessons/model/lesson-release';
import { LESSON_TITLE_MAX_LENGTH } from '@/features/admin/modules/lessons/config/lessons.config';

export function LessonFormDialog({
  lesson,
  pending,
  onSave,
  onClose,
}: {
  lesson: CourseOutlineLesson | null;
  pending: boolean;
  onSave: (title: string, audience: LessonAudience) => Promise<void>;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formId = useId();
  const titleRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(lesson?.title ?? '');
  const [audience, setAudience] = useState<LessonAudience>(lesson?.audience ?? 'STUDENT');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<ActionFailure | null>(null);
  const [confirmingAudience, setConfirmingAudience] = useState(false);
  // A second click can arrive before `pending` disables the button, and would add a duplicate.
  const submitting = useRef(false);

  const close = () => {
    dialogRef.current?.close();
  };

  const save = async () => {
    if (submitting.current) return;
    setTitleError(null);
    setSubmitError(null);
    submitting.current = true;
    try {
      await onSave(title.trim(), audience);
      close();
    } catch (error) {
      setSubmitError({ error });
    } finally {
      submitting.current = false;
    }
  };

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim()) {
      setTitleError('Enter a lesson title.');
      // Screen readers read the error with the field.
      titleRef.current?.focus();
      return;
    }

    if (lesson && audienceChangeAffectsStudents(lesson, audience)) {
      setConfirmingAudience(true);
      return;
    }
    void save();
  };

  return (
    <Modal
      open
      dialogRef={dialogRef}
      size="sm"
      icon={BookOpen}
      title={lesson ? 'Edit lesson' : 'Add lesson'}
      description={
        lesson
          ? undefined
          : 'New lessons start as drafts and can be published when they’re ready. A lesson can’t be moved to another module later, only copied.'
      }
      locked={pending}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="secondary" disabled={pending} onClick={close}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={pending}>
            {pending ? 'Saving…' : lesson ? 'Save changes' : 'Add lesson'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate>
        {submitError && <ActionError failure={submitError} className="mb-4" />}
        <FormField label="Title" required error={titleError ?? undefined}>
          {(aria) => (
            <Input
              {...aria}
              ref={titleRef}
              value={title}
              maxLength={LESSON_TITLE_MAX_LENGTH}
              autoComplete="off"
              autoFocus
              disabled={pending}
              onChange={(event) => {
                setTitle(event.target.value);
                setTitleError(null);
                setSubmitError(null);
              }}
            />
          )}
        </FormField>
        <FormField
          label="Audience"
          help="Choose Teachers only for answer keys and teaching notes. Teachers can release all other lessons to students."
        >
          {(aria) => (
            <Select
              {...aria}
              className="w-full"
              value={audience}
              disabled={pending}
              onChange={(event) => {
                setAudience(event.target.value === 'TEACHER_ONLY' ? 'TEACHER_ONLY' : 'STUDENT');
              }}
            >
              <option value="STUDENT">Students</option>
              <option value="TEACHER_ONLY">Teachers only</option>
            </Select>
          )}
        </FormField>
      </form>
      {lesson && confirmingAudience && (
        <LessonAudienceDialog
          title={lesson.title}
          releaseCount={lesson.releaseCount}
          nextAudience={audience}
          onConfirm={() => {
            setConfirmingAudience(false);
            void save();
          }}
          onCancel={() => {
            setConfirmingAudience(false);
          }}
        />
      )}
    </Modal>
  );
}
