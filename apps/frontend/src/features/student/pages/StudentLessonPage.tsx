import { Skeleton } from '@/components/ui/skeleton';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useParams } from 'react-router';
import { courseThumbnailKey } from '@/components/course/course-thumbnails';
import { Alert } from '@/components/ui/alert';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { ErrorState } from '@/components/ui/error-state';
import { isStatus404 } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { scrollToElement } from '@/lib/scroll';
import { StudentLessonAssignments } from '../components/StudentAssignments';
import { StudentCourseProblem } from '../components/StudentCourseProblem';
import { StudentLearningOutline } from '../components/course/StudentLearningOutline';
import { StudentLessonActions } from '../components/course/StudentLessonActions';
import { StudentLessonContent } from '@/features/lesson-content/StudentLessonContent';
import { StudentLessonViewer } from '../components/course/StudentLessonViewer';
import { StudentPageNotice } from '../components/StudentPageNotice';
import { getCourseProblem, LESSON_HIDDEN_MESSAGE } from '../model/course-problem';
import { useStudentDeliveryOutline } from '../queries';
import { useStudentLessonContent } from '@/features/lesson-content/queries';
import { pageClass } from '../components/student-styles';
import { usePageTitle } from '@/lib/use-page-title';

/** True where the outline fits beside the lesson (Tailwind `lg`). */
function hasRoomForOutline() {
  return typeof window.matchMedia !== 'function' || window.matchMedia('(min-width: 64rem)').matches;
}

export function StudentLessonPage() {
  const { deliveryId = '', lessonId = '' } = useParams();
  const [outlineOpen, setOutlineOpen] = useState(hasRoomForOutline);
  const outlineRef = useRef<HTMLDivElement>(null);
  const outlineQuery = useStudentDeliveryOutline(deliveryId);
  const { data: outline, error: outlineError } = outlineQuery;
  const modules = outline?.modules ?? [];
  const moduleIndex = modules.findIndex((item) =>
    item.lessons.some((moduleLesson) => moduleLesson.id === lessonId),
  );
  const contentQuery = useStudentLessonContent(deliveryId, lessonId, moduleIndex !== -1);
  // The teacher hid the lesson after the outline was loaded, so the outline is out of date too.
  const lessonHidden = isStatus404(contentQuery.error);
  const refetchOutline = outlineQuery.refetch;
  useEffect(() => {
    if (lessonHidden) void refetchOutline();
  }, [lessonHidden, refetchOutline]);
  const lessonTitle = modules[moduleIndex]?.lessons.find((item) => item.id === lessonId)?.title;
  const courseTitle = outline?.course.title;
  usePageTitle(lessonTitle ?? 'Lesson', courseTitle ?? 'Courses');

  const toggleOutline = () => {
    const open = !outlineOpen;
    flushSync(() => {
      setOutlineOpen(open);
    });
    // On small screens the outline opens below the lesson, out of sight.
    if (open && outlineRef.current && !hasRoomForOutline()) {
      scrollToElement(outlineRef.current);
      outlineRef.current.focus({ preventScroll: true });
    }
  };

  // A failed background reload keeps the lesson; lost access does not.
  if (outlineError && (!outline || getCourseProblem(outlineError) !== 'failed')) {
    return (
      <StudentCourseProblem
        deliveryId={deliveryId}
        error={outlineError}
        onRetry={() => void outlineQuery.refetch()}
      />
    );
  }

  if (!outline) {
    return (
      <div role="status" aria-label="Loading lesson" className={pageClass}>
        <Skeleton className="h-5 w-64 max-w-full" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  const contentProblem = contentQuery.error ? getCourseProblem(contentQuery.error) : undefined;
  if (contentProblem === 'ended') {
    return (
      <StudentCourseProblem
        deliveryId={deliveryId}
        error={contentQuery.error}
        onRetry={() => void contentQuery.refetch()}
      />
    );
  }

  if (moduleIndex === -1 || contentProblem === 'missing') {
    return (
      <StudentPageNotice
        title="Lesson unavailable"
        message={LESSON_HIDDEN_MESSAGE}
        back={{ label: 'Back to course', to: PATHS.student.course(deliveryId) }}
      />
    );
  }

  const { course } = outline;
  const thumbnail = courseThumbnailKey(course);
  const module = modules[moduleIndex];
  const lessonNumber = module.lessons.findIndex((item) => item.id === lessonId) + 1;
  const lesson = module.lessons[lessonNumber - 1];
  const lessons = modules.flatMap((item) => item.lessons);
  const position = lessons.indexOf(lesson);
  const content = contentQuery.data;
  // Completing a lesson other than the one on screen can't be undone, so check they match.
  const contentMatches = content?.lessonId === lessonId;

  return (
    <section className={pageClass} aria-labelledby="student-lesson-title">
      <Breadcrumb
        items={[
          { label: 'Courses', to: PATHS.student.courses },
          { label: course.title, to: PATHS.student.course(deliveryId) },
          { label: lesson.title },
        ]}
      />
      <div
        className={`grid min-w-0 items-start gap-6 ${
          outlineOpen ? 'lg:grid-cols-[minmax(0,1fr)_20rem]' : 'grid-cols-1'
        }`}
      >
        <div className="min-w-0 space-y-6">
          <StudentLessonViewer
            title={lesson.title}
            thumbnail={thumbnail}
            completed={lesson.completed}
            place={`Module ${String(moduleIndex + 1)}: ${module.title} · Lesson ${String(lessonNumber)} of ${String(module.lessons.length)}`}
            outlineOpen={outlineOpen}
            onToggleOutline={toggleOutline}
          >
            {content && contentMatches ? (
              // The offset is the sticky header's height. Jumps and contents stay below it.
              <div className="min-w-0 [--lx-sticky-offset:65px]">
                <StudentLessonContent
                  deliveryId={deliveryId}
                  lessonId={lessonId}
                  content={content}
                />
              </div>
            ) : content ? (
              <Alert>The lesson content did not match this lesson.</Alert>
            ) : contentQuery.isError ? (
              <ErrorState
                error={contentQuery.error}
                context="We couldn't load this lesson."
                onRetry={() => void contentQuery.refetch()}
              />
            ) : (
              <div role="status" aria-label="Loading lesson content" className="min-h-64 space-y-4">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-5 w-full" />
                <Skeleton className="h-40 w-full" />
              </div>
            )}
          </StudentLessonViewer>
          <StudentLessonAssignments deliveryId={deliveryId} lessonId={lessonId} />
          <StudentLessonActions
            key={lessonId}
            deliveryId={deliveryId}
            lesson={lesson}
            previous={lessons[position - 1]}
            next={lessons[position + 1]}
            canComplete={contentMatches}
          />
        </div>
        <div
          id="student-course-outline"
          ref={outlineRef}
          hidden={!outlineOpen}
          tabIndex={-1}
          // Stays in view beside a long lesson, below the sticky header.
          className="scrollbar-subtle min-w-0 scroll-mt-20 rounded-lg outline-none lg:sticky lg:top-20 lg:max-h-[calc(100svh-6rem)] lg:overflow-y-auto"
        >
          <StudentLearningOutline outline={outline} currentLessonId={lessonId} />
        </div>
      </div>
    </section>
  );
}
