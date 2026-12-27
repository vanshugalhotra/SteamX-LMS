import { useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useNativeDialog } from '@/components/ui/use-native-dialog';
import type { CourseOutlineLesson } from '../model/types';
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
  const { dialogRef, close: closeDialog } = useNativeDialog();
  const [title, setTitle] = useState(lesson?.title ?? '');
  const [audience, setAudience] = useState<LessonAudience>(lesson?.audience ?? 'STUDENT');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<ActionFailure | null>(null);
  const [confirmingAudience, setConfirmingAudience] = useState(false);
  // A second click can arrive before `pending` disables the button, and would add a duplicate.
  const submitting = useRef(false);

  const close = () => {
    if (dialogRef.current?.open) closeDialog();
    else onClose();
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
      return;
    }

    if (lesson && audienceChangeAffectsStudents(lesson, audience)) {
      setConfirmingAudience(true);
      return;
    }
    void save();
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={(event) => {
        // React bubbles `close` from the audience confirmation inside this dialog.
        if (event.target === event.currentTarget) onClose();
      }}
      onCancel={(event) => {
        if (pending) event.preventDefault();
      }}
      aria-labelledby="lesson-dialog-title"
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl border-0 bg-white p-6 text-brand-navy shadow-2xl backdrop:bg-ink/40"
    >
      <form onSubmit={submit} noValidate>
        <h2 id="lesson-dialog-title" className="text-lg font-semibold">
          {lesson ? 'Edit lesson' : 'Add lesson'}
        </h2>
        {!lesson && (
          <p className="mt-1 text-xs text-gray-600">
            New lessons start as drafts and can be published when they’re ready. A lesson can’t be
            moved to another module later.
          </p>
        )}
        {submitError && <ActionError failure={submitError} className="mt-4" />}
        <label htmlFor="lesson-title" className="mb-1 mt-5 block text-sm font-medium">
          Title <span aria-hidden="true">*</span>
        </label>
        <Input
          id="lesson-title"
          value={title}
          maxLength={LESSON_TITLE_MAX_LENGTH}
          autoComplete="off"
          autoFocus
          required
          aria-invalid={titleError !== null}
          aria-describedby={titleError ? 'lesson-title-error' : undefined}
          disabled={pending}
          onChange={(event) => {
            setTitle(event.target.value);
            setTitleError(null);
            setSubmitError(null);
          }}
        />
        {titleError && (
          <p
            id="lesson-title-error"
            role="alert"
            className="mt-1 text-[11px] font-medium text-danger"
          >
            {titleError}
          </p>
        )}
        <label htmlFor="lesson-audience" className="mb-1 mt-4 block text-sm font-medium">
          Audience
        </label>
        <p id="lesson-audience-help" className="mb-2 text-xs text-gray-600">
          Choose Teachers only for answer keys and teaching notes. Teachers can release all other
          lessons to students.
        </p>
        <Select
          id="lesson-audience"
          aria-describedby="lesson-audience-help"
          value={audience}
          disabled={pending}
          onChange={(event) => {
            setAudience(event.target.value === 'TEACHER_ONLY' ? 'TEACHER_ONLY' : 'STUDENT');
          }}
        >
          <option value="STUDENT">Students</option>
          <option value="TEACHER_ONLY">Teachers only</option>
        </Select>
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="secondary" disabled={pending} onClick={close}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving…' : lesson ? 'Save changes' : 'Add lesson'}
          </Button>
        </div>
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
    </dialog>
  );
}
