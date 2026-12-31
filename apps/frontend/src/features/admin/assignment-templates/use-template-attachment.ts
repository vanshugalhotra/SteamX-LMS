import { useEffect, useMemo } from 'react';
import { useWatch, type UseFormReturn } from 'react-hook-form';
import type { AsyncOption } from '@/components/ui/async-select';
import type { CourseOutlineModule } from '@/features/admin/courses/model/types';
import { useCourseOutline, useCourses } from '@/features/admin/courses/queries';
import type { AssignmentTemplate } from '@/features/assignments/model/types';
import { CONTENT_STATUS_PRESENTATION, type ContentStatus } from '@/lib/content-status';
import type { AssignmentTemplateFormValues } from './model/schemas';

const withStatus = (title: string, status: ContentStatus) =>
  status === 'ACTIVE' ? title : `${title} (${CONTENT_STATUS_PRESENTATION[status].label})`;

/** Each module, then its lessons. Copies attached to a teacher-only lesson could never be published. */
function attachOptions(modules: CourseOutlineModule[]): AsyncOption[] {
  return [
    { value: '', label: 'Whole course' },
    ...modules.flatMap((module) => [
      { value: module.id, label: withStatus(module.title, module.status) },
      ...module.lessons
        .filter((lesson) => lesson.audience === 'STUDENT')
        .map((lesson) => ({
          value: lesson.id,
          label: withStatus(`${module.title} › ${lesson.title}`, lesson.status),
        })),
    ]),
  ];
}

/** The course, module or lesson a template belongs to: its choices, and whether they still work. */
export function useTemplateAttachment(
  { control, setValue }: UseFormReturn<AssignmentTemplateFormValues>,
  { template, copyFrom }: { template?: AssignmentTemplate; copyFrom?: AssignmentTemplate },
) {
  const isEdit = template !== undefined;
  const source = template ?? copyFrom;
  const courseId = useWatch({ control, name: 'courseId' });
  const lessonId = useWatch({ control, name: 'lessonId' });
  const courses = useCourses({ page: 1, limit: 100, q: '' }, { enabled: !isEdit });
  // An existing template needs the outline only to check its lesson.
  const outline = useCourseOutline(isEdit && !template.lessonId ? '' : courseId);
  const courseOptions = useMemo<AsyncOption[]>(
    () =>
      (courses.data?.items ?? [])
        .filter((course) => course.status !== 'ARCHIVED')
        .map((course) => ({ value: course.id, label: withStatus(course.title, course.status) })),
    [courses.data?.items],
  );
  const attachToOptions = useMemo(
    () => attachOptions(outline.data?.modules ?? []),
    [outline.data?.modules],
  );
  const courseName =
    courseOptions.find((option) => option.value === courseId)?.label ??
    (source?.courseId === courseId ? source.courseTitle : '');

  // Teachers can't publish a copy attached to a teacher-only lesson, so it isn't carried over.
  const sourceLessonId = source?.lessonId;
  const lessonUnavailable = Boolean(
    sourceLessonId &&
    outline.data &&
    courseId === source.courseId &&
    !attachToOptions.some((option) => option.value === sourceLessonId),
  );
  useEffect(() => {
    if (!isEdit && lessonUnavailable && lessonId === sourceLessonId) {
      setValue('lessonId', '');
    }
  }, [isEdit, lessonUnavailable, sourceLessonId, setValue, lessonId]);

  return { courses, outline, courseOptions, attachToOptions, courseName, lessonUnavailable };
}

export type TemplateAttachment = ReturnType<typeof useTemplateAttachment>;
