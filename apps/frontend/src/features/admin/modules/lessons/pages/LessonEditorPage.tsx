import { useState } from 'react';
import { useParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { PATHS } from '@/lib/paths';
import { useCourseOutline } from '@/features/admin/courses/queries';
import { LessonEditor } from '../components/LessonEditor';
import { locateLesson } from '../model/lesson-location';
import { useLesson, useLessonContent } from '../queries';

export function LessonEditorPage() {
  const { id = '' } = useParams();
  const lesson = useLesson(id);
  const content = useLessonContent(id);
  // Breadcrumb, neighbours and publish state; content can be edited without them.
  const outline = useCourseOutline(lesson.data?.courseId ?? '');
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
        location={locateLesson(outline.data, lesson.data.id)}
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
