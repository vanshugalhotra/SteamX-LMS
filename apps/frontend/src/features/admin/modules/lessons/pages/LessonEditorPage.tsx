import { useState } from 'react';
import { useParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { PATHS } from '@/lib/paths';
import { useCourse } from '@/features/admin/courses/queries';
import { useCourseModule } from '@/features/admin/modules/queries';
import { LessonEditor } from '../components/LessonEditor';
import { useLesson, useLessonContent } from '../queries';

export function LessonEditorPage() {
  const { id = '' } = useParams();
  const lesson = useLesson(id);
  const content = useLessonContent(id);
  // Breadcrumb names only; the editor works without them while they load.
  const course = useCourse(lesson.data?.courseId ?? '');
  const courseModule = useCourseModule(lesson.data?.moduleId ?? '');
  const [reloadCount, setReloadCount] = useState(0);

  if (lesson.isPending || content.isPending) {
    return <div role="status" className="h-52 animate-pulse rounded-3xl bg-gray-100" />;
  }
  const error = lesson.error ?? content.error;
  if (error || !lesson.data || !content.data) {
    return (
      <RecordError
        resource="Lesson"
        error={error}
        backTo={PATHS.admin.courses}
        backLabel="Back to courses"
        onRetry={() => {
          void (lesson.error ? lesson.refetch() : content.refetch());
        }}
      />
    );
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl">
      <LessonEditor
        key={`${lesson.data.id}-${String(reloadCount)}`}
        lesson={lesson.data}
        content={content.data}
        crumbs={{
          courseTitle: course.data?.title,
          moduleTitle: courseModule.data?.title,
          modulePosition: courseModule.data?.position,
        }}
        onReload={() => {
          void content.refetch().then((result) => {
            if (result.isSuccess) {
              setReloadCount((count) => count + 1);
            }
          });
        }}
      />
    </div>
  );
}
