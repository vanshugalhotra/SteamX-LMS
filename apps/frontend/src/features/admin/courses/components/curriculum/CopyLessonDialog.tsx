import { useId, useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { AsyncSelect } from '@/components/ui/async-select';
import { staticOptionSearch } from '@/components/ui/async-select-utils';
import { Button } from '@/components/ui/button';
import { ActionError, ErrorState, type ActionFailure } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { Modal } from '@/components/ui/modal';
import { useCopyLesson } from '@/features/admin/modules/lessons/queries';
import { CONTENT_STATUS_PRESENTATION, type ContentStatus } from '@/lib/content-status';
import type { CourseOutline, CourseOutlineLesson } from '../../model/types';
import { useCourseOutline, useCourses } from '../../queries';

interface Target {
  id: string;
  title: string;
  status: ContentStatus;
}

/** Archived courses and modules are left out, as in "Add lesson". */
function toOptions(targets: Target[] = []) {
  return targets
    .filter(({ status }) => status !== 'ARCHIVED')
    .map(({ id, title, status }) => ({
      value: id,
      label: title,
      description: status === 'DRAFT' ? CONTENT_STATUS_PRESENTATION.DRAFT.label : undefined,
    }));
}

export function CopyLessonDialog({
  lesson,
  course,
  moduleId: currentModuleId,
  onClose,
}: {
  lesson: CourseOutlineLesson;
  /** The course and module the lesson is in now, chosen at first. */
  course: CourseOutline['course'];
  moduleId: string;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formId = useId();
  const [courseId, setCourseId] = useState(course.status === 'ARCHIVED' ? '' : course.id);
  const [moduleId, setModuleId] = useState(currentModuleId);
  const [showErrors, setShowErrors] = useState(false);
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  // A second click can arrive before `isPending` disables the button, and would add a duplicate.
  const submitting = useRef(false);
  const courses = useCourses({ page: 1, limit: 100, q: '' });
  const outline = useCourseOutline(courseId);
  const copyLesson = useCopyLesson();

  const courseOptions = toOptions(courses.data?.items);
  const moduleOptions = toOptions(outline.data?.modules);
  const courseTitle =
    courseId === course.id
      ? course.title
      : courseOptions.find(({ value }) => value === courseId)?.label;
  const selectedModule = moduleOptions.find(({ value }) => value === moduleId);
  const loadError = courses.isError ? courses : outline.isError ? outline : null;

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current) return;
    setFailure(null);
    if (!selectedModule) {
      setShowErrors(true);
      return;
    }
    submitting.current = true;
    try {
      await copyLesson.mutateAsync({ id: lesson.id, moduleId: selectedModule.value });
      toast.success(`Lesson copied to “${selectedModule.label}” as Draft`);
      dialogRef.current?.close();
    } catch (error) {
      setFailure({ error });
    } finally {
      submitting.current = false;
    }
  };

  return (
    <Modal
      open
      dialogRef={dialogRef}
      size="sm"
      icon={Copy}
      title={`Copy “${lesson.title}”`}
      description="The copy is added at the end of the module as a draft, with the same content and files. Assignments and releases are not copied."
      locked={copyLesson.isPending}
      onClose={onClose}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={copyLesson.isPending}
            onClick={() => dialogRef.current?.close()}
          >
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={copyLesson.isPending}>
            {copyLesson.isPending ? 'Copying…' : 'Copy lesson'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={(event) => void submit(event)} noValidate>
        {failure && <ActionError failure={failure} className="mb-4" />}
        {loadError && (
          <ErrorState error={loadError.error} onRetry={() => void loadError.refetch()} />
        )}
        <FormField
          label="Course"
          required
          error={showErrors && !courseId ? 'Choose a course.' : undefined}
        >
          {(aria) => (
            <AsyncSelect
              {...aria}
              value={courseId}
              initialLabel={courseTitle}
              onChange={(value) => {
                setCourseId(value);
                setModuleId('');
                setShowErrors(false);
              }}
              disabled={copyLesson.isPending}
              placeholder="Select a course"
              useSearch={(search) => ({
                ...staticOptionSearch(courseOptions, search),
                isPending: courses.isPending,
                isError: courses.isError,
              })}
            />
          )}
        </FormField>
        <FormField
          label="Module"
          required
          error={showErrors && courseId && !selectedModule ? 'Choose a module.' : undefined}
        >
          {(aria) => (
            <AsyncSelect
              {...aria}
              value={selectedModule?.value ?? ''}
              initialLabel={selectedModule?.label}
              onChange={(value) => {
                setModuleId(value);
                setShowErrors(false);
              }}
              disabled={copyLesson.isPending || !courseId}
              placeholder={courseId ? 'Select a module' : 'Choose a course first'}
              emptyText="No modules to copy into."
              useSearch={(search) => ({
                ...staticOptionSearch(moduleOptions, search),
                isPending: outline.isPending && courseId !== '',
                isError: outline.isError,
              })}
            />
          )}
        </FormField>
      </form>
    </Modal>
  );
}
