import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { StudentLessonBreadcrumb, StudentLessonState } from '../components/StudentLessonChrome';
import { StudentLessonCompletionAction } from '../components/StudentLessonCompletionAction';
import { StudentLearningOutline } from '../components/StudentLearningOutline';
import { StudentLessonNavigation } from '../components/StudentLessonNavigation';
import {
  StudentLessonViewer,
  type StudentLessonContentState,
} from '../components/StudentLessonViewer';
import {
  useCompleteStudentLesson,
  useStudentDeliveryOutline,
  useStudentDeliveryProgress,
  useStudentLessonContent,
} from '../queries';

function isApiStatus(error: unknown, status: number) {
  return error instanceof ApiError && error.status === status;
}

export function StudentLessonPage() {
  const { deliveryId = '', lessonId = '' } = useParams();
  const [outlineOpen, setOutlineOpen] = useState(true);
  const outlineQuery = useStudentDeliveryOutline(deliveryId);
  const progressQuery = useStudentDeliveryProgress(deliveryId);
  const completionMutation = useCompleteStudentLesson();
  const lesson = outlineQuery.data?.modules
    .flatMap((module) => module.lessons)
    .find((outlineLesson) => outlineLesson.id === lessonId);
  const module = outlineQuery.data?.modules.find((outlineModule) =>
    outlineModule.lessons.some((outlineLesson) => outlineLesson.id === lessonId),
  );
  const contentQuery = useStudentLessonContent(
    deliveryId,
    lessonId,
    Boolean(outlineQuery.isSuccess && progressQuery.isSuccess && lesson),
  );
  const retryOutline = () => {
    void Promise.all([outlineQuery.refetch(), progressQuery.refetch()]);
  };
  const retryContent = () => {
    void contentQuery.refetch();
  };
  const completeLesson = () => {
    completionMutation.mutate({ deliveryId, lessonId });
  };

  if (!deliveryId || !lessonId) {
    return (
      <StudentLessonState
        title="Lesson unavailable"
        message="This lesson is not available to your account."
        retryable={false}
      />
    );
  }

  if (outlineQuery.isPending || progressQuery.isPending) {
    return (
      <section className="space-y-4" aria-labelledby="student-lesson-loading">
        <nav aria-label="Breadcrumb" className="text-xs text-gray-600">
          <Link to={PATHS.student.courses} className="hover:underline">
            Courses
          </Link>
          <span aria-hidden="true"> / Lesson</span>
        </nav>
        <div
          id="student-lesson-loading"
          role="status"
          aria-label="Loading lesson"
          className="h-64 animate-pulse rounded-3xl bg-gray-100"
        />
      </section>
    );
  }

  const accessDenied =
    isApiStatus(outlineQuery.error, 403) || isApiStatus(progressQuery.error, 403);
  if (accessDenied) {
    return (
      <StudentLessonState
        title="Course access unavailable"
        message="This course subscription is inactive or expired. Ask your school to renew access."
        onRetry={retryOutline}
        accessDenied
      />
    );
  }

  const emptyOutline =
    isApiStatus(outlineQuery.error, 404) &&
    progressQuery.isSuccess &&
    progressQuery.data.totalLessons === 0;
  if (emptyOutline) {
    return (
      <StudentLessonState
        title="No lessons released yet"
        message="There are no lessons available in this course right now. Check back when your teacher releases the course content."
        retryable={false}
      />
    );
  }

  const unavailableDelivery =
    (isApiStatus(outlineQuery.error, 404) && isApiStatus(progressQuery.error, 404)) ||
    (isApiStatus(outlineQuery.error, 404) &&
      progressQuery.isSuccess &&
      progressQuery.data.totalLessons > 0) ||
    (outlineQuery.isSuccess && isApiStatus(progressQuery.error, 404));
  if (unavailableDelivery) {
    return (
      <StudentLessonState
        title="Lesson unavailable"
        message="This lesson is not available to your account."
        retryable={false}
      />
    );
  }

  const outlineError =
    [outlineQuery.error, progressQuery.error].find((error) => !isApiStatus(error, 404)) ??
    outlineQuery.error ??
    progressQuery.error;
  if (outlineError || !outlineQuery.data || !progressQuery.data) {
    return (
      <StudentLessonState
        title="Lesson unavailable"
        message={
          outlineError
            ? `We couldn't load this lesson right now. ${getErrorMessage(outlineError)}`
            : 'We could not load your course outline.'
        }
        onRetry={retryOutline}
      />
    );
  }

  if (!lesson || !module) {
    return (
      <StudentLessonState
        title="Lesson unavailable"
        message="This lesson is not available to your account."
        retryable={false}
      />
    );
  }

  const { course, modules } = outlineQuery.data;
  const { totalLessons, completedLessons } = progressQuery.data;
  const lessons = modules.flatMap((courseModule) => courseModule.lessons);
  const completionMatchesLesson =
    completionMutation.variables?.deliveryId === deliveryId &&
    completionMutation.variables.lessonId === lessonId;
  const lessonContent = contentQuery.data?.lessonId === lessonId ? contentQuery.data : undefined;
  const title = lessonContent?.title ?? lesson.title;
  const contentForbidden = isApiStatus(contentQuery.error, 403);
  const contentNotFound = isApiStatus(contentQuery.error, 404);
  const contentState: StudentLessonContentState = contentQuery.isPending
    ? { status: 'loading' }
    : contentForbidden
      ? { status: 'access-denied' }
      : contentNotFound
        ? {
            status: 'unavailable',
            message: 'This released lesson or its content is no longer available.',
          }
        : contentQuery.error
          ? {
              status: 'error',
              message: `We couldn't load this lesson right now. ${getErrorMessage(contentQuery.error)}`,
            }
          : lessonContent
            ? { status: 'ready', content: lessonContent }
            : { status: 'unavailable', message: 'The lesson content did not match this lesson.' };

  return (
    <section className="space-y-4" aria-labelledby="student-lesson-title">
      <StudentLessonBreadcrumb
        deliveryId={deliveryId}
        courseTitle={course.title}
        current={lesson.title}
      />
      <div
        className={`grid min-w-0 items-start gap-5 ${
          outlineOpen ? 'lg:grid-cols-[minmax(0,1fr)_20rem]' : 'grid-cols-1'
        }`}
      >
        <StudentLessonViewer
          title={title}
          modulePosition={module.position}
          lessonPosition={lesson.position}
          deliveryId={deliveryId}
          lessonId={lessonId}
          state={contentState}
          onRetry={retryContent}
          outlineOpen={outlineOpen}
          onToggleOutline={() => {
            setOutlineOpen((open) => !open);
          }}
        />
        <div id="student-course-outline" hidden={!outlineOpen} className="min-w-0">
          <StudentLearningOutline
            courseTitle={course.title}
            completedLessons={completedLessons}
            totalLessons={totalLessons}
            modules={modules}
            deliveryId={deliveryId}
            currentLessonId={lessonId}
          />
        </div>
      </div>
      <StudentLessonNavigation
        deliveryId={deliveryId}
        lessonId={lessonId}
        lessons={lessons}
        completionAction={
          contentState.status === 'ready' ? (
            <StudentLessonCompletionAction
              completed={lesson.completed}
              pending={completionMatchesLesson && completionMutation.isPending}
              error={completionMatchesLesson ? completionMutation.error : null}
              onComplete={completeLesson}
            />
          ) : null
        }
      />
    </section>
  );
}
