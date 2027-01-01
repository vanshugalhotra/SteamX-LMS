import { Skeleton } from '@/components/ui/skeleton';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { PATHS } from '@/lib/paths';
import { toastError } from '@/lib/toast-error';
import { useCourseOutline } from '@/features/admin/courses/queries';
import { LessonEditor } from '../components/LessonEditor';
import { locateLesson } from '../model/lesson-location';
import { useLesson, useLessonContent } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

export function LessonEditorPage() {
  const { id = '' } = useParams();
  // Keyed, so each lesson waits for its own fresh data before the editor opens.
  return <LessonEditorLoader key={id} id={id} />;
}

function LessonEditorLoader({ id }: { id: string }) {
  const [searchParams] = useSearchParams();
  const lesson = useLesson(id);
  const content = useLessonContent(id);
  // Breadcrumb, neighbours and publish state; content can be edited without them.
  const outline = useCourseOutline(lesson.data?.courseId ?? '');
  const [reloadCount, setReloadCount] = useState(0);
  const [opened, setOpened] = useState(false);
  usePageTitle(lesson.data ? `Edit ${lesson.data.title}` : 'Edit lesson', 'Courses & Lessons');

  // The editor copies the data when it mounts, so a cached copy must not open it.
  const refreshing = [lesson, content].some(
    (query) => query.isFetching && !query.isFetchedAfterMount,
  );
  if (lesson.isPending || content.isPending || (!opened && refreshing)) {
    return <Skeleton label="Loading lesson" className="h-52" />;
  }
  const error = lesson.error ?? content.error;
  // Once open, a failed refetch must not unmount the editor and lose its edits.
  if (!lesson.data || !content.data || (!opened && error)) {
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
  if (!opened) setOpened(true);

  const reload = async () => {
    const results = await Promise.all([lesson.refetch(), content.refetch()]);
    const failed = results.find((result) => result.isError);
    if (failed) toastError(failed.error);
    else setReloadCount((count) => count + 1);
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl">
      <LessonEditor
        key={`${lesson.data.id}-${String(reloadCount)}`}
        lesson={lesson.data}
        content={content.data}
        location={locateLesson(outline.data, lesson.data.id)}
        // Only when the page opens: Reload happens while editing and should stay there.
        initialView={
          reloadCount === 0 && searchParams.get('view') === 'preview' ? 'preview' : 'edit'
        }
        onReload={() => {
          void reload();
        }}
      />
    </div>
  );
}
