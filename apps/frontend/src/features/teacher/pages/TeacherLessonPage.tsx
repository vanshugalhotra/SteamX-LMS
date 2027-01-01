import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { Spinner } from '@/components/ui/spinner';
import { DeliveryBlockedNotice } from '@/features/deliveries/components/DeliveryBlockedNotice';
import { LessonReleaseButton } from '@/features/deliveries/components/LessonReleaseButton';
import { LessonTaughtControl } from '@/features/deliveries/components/LessonTaughtControl';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import { useDelivery } from '@/features/deliveries/queries';
import { StudentLessonContent } from '@/features/student/components/StudentLessonContent';
import { useStudentLessonContent } from '@/features/student/queries';
import {
  API_ERROR_CODE,
  getErrorMessage,
  getLoadError,
  hasErrorCode,
  isStatus404,
} from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import type { TeacherOutlineLesson } from '../lessons/lesson-outline';
import { useTeacherLessonOutline } from '../lessons/queries';
import { usePageTitle } from '@/lib/use-page-title';

function LessonState({
  title,
  message,
  onRetry,
  deliveryId,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
  deliveryId: string;
}) {
  return (
    <section className="space-y-4" aria-labelledby="teacher-lesson-state-title">
      <h1 id="teacher-lesson-state-title" className="text-xl font-semibold text-brand-navy">
        {title}
      </h1>
      <Alert>{message}</Alert>
      <div className="flex gap-3">
        {onRetry && (
          <Button type="button" variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        )}
        <ButtonLink to={PATHS.teacher.delivery(deliveryId)} variant="secondary">
          Back to delivery
        </ButtonLink>
      </div>
    </section>
  );
}

function AudienceBadge({ lesson }: { lesson: TeacherOutlineLesson }) {
  if (lesson.audience === 'TEACHER_ONLY') return <Badge variant="neutral">Teacher only</Badge>;
  return lesson.released ? (
    <Badge variant="success">Released</Badge>
  ) : (
    <Badge variant="warning">Not released</Badge>
  );
}

export function TeacherLessonPage() {
  const { id = '', lessonId = '' } = useParams();
  const deliveryQuery = useDelivery(id);
  const outlineQuery = useTeacherLessonOutline(id);
  const outline = outlineQuery.outline;
  const lessonIndex = outline?.lessons.findIndex((lesson) => lesson.id === lessonId) ?? -1;
  const lesson = outline && lessonIndex >= 0 ? outline.lessons[lessonIndex] : undefined;
  // Content is only requested for a lesson the outline lists; teachers can open unreleased ones.
  const contentQuery = useStudentLessonContent(id, lessonId, Boolean(lesson));
  const loadedTitle =
    contentQuery.data?.lessonId === lessonId ? contentQuery.data.title : undefined;
  usePageTitle(
    loadedTitle ?? lesson?.title ?? 'Lesson',
    deliveryQuery.data?.label ?? 'My deliveries',
  );

  if (!id || !lessonId) {
    return (
      <LessonState
        deliveryId={id}
        title="Lesson unavailable"
        message="This lesson is not available."
      />
    );
  }
  if (outlineQuery.isPending || deliveryQuery.isPending) {
    return (
      <div
        role="status"
        aria-label="Loading lesson"
        className="h-64 animate-pulse rounded-3xl bg-gray-100"
      />
    );
  }
  const loadError = (outline ? null : outlineQuery.error) ?? getLoadError(deliveryQuery);
  if (loadError) {
    const notFound = isStatus404(loadError);
    return notFound ? (
      <LessonState
        deliveryId={id}
        title="Lesson unavailable"
        message="This delivery isn't available, or you aren't assigned to it."
      />
    ) : (
      <LessonState
        deliveryId={id}
        title="Lesson unavailable"
        message={`We couldn't load this lesson right now. ${getErrorMessage(loadError)}`}
        onRetry={() => {
          void Promise.all([outlineQuery.refetch(), deliveryQuery.refetch()]);
        }}
      />
    );
  }
  if (!outline || !lesson) {
    return (
      <LessonState
        deliveryId={id}
        title="Lesson unavailable"
        message="This lesson is not available in this delivery."
      />
    );
  }

  const delivery = deliveryQuery.data;
  const previous = lessonIndex > 0 ? outline.lessons[lessonIndex - 1] : undefined;
  const next = outline.lessons.at(lessonIndex + 1);
  const content = contentQuery.data?.lessonId === lessonId ? contentQuery.data : undefined;

  let body;
  if (contentQuery.isPending) {
    body = (
      <div
        role="status"
        aria-label="Loading lesson content"
        className="grid min-h-64 place-items-center rounded-3xl bg-white p-8 shadow-sm"
      >
        <Spinner className="size-8 border-4 text-brand-teal" />
      </div>
    );
  } else if (
    hasErrorCode(contentQuery.error, API_ERROR_CODE.SUBSCRIPTION_EXPIRED) ||
    (isStatus404(contentQuery.error) && delivery && isDeliveryBlocked(delivery))
  ) {
    body = (
      <Alert>
        This lesson can&apos;t be opened while the delivery is inactive or has no current
        subscription.
      </Alert>
    );
  } else if (isStatus404(contentQuery.error)) {
    body = (
      <Alert>
        Lesson unavailable. It may no longer exist, or you may not be assigned to this delivery.
      </Alert>
    );
  } else if (contentQuery.error && !content) {
    body = (
      <div className="space-y-3">
        <Alert>{`We couldn't load this lesson right now. ${getErrorMessage(contentQuery.error)}`}</Alert>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            void contentQuery.refetch();
          }}
        >
          Try again
        </Button>
      </div>
    );
  } else if (content) {
    body = (
      <div className="min-w-0 rounded-3xl bg-white p-5 shadow-sm sm:p-8">
        <StudentLessonContent deliveryId={id} lessonId={lessonId} content={content} />
      </div>
    );
  } else {
    body = <Alert>The lesson content did not match this lesson.</Alert>;
  }

  return (
    <section className="space-y-4" aria-labelledby="teacher-lesson-title">
      <Breadcrumb
        items={[
          { label: 'My deliveries', to: PATHS.teacher.deliveries },
          { label: delivery?.displayName ?? 'Delivery', to: PATHS.teacher.delivery(id) },
          { label: lesson.title },
        ]}
      />
      {delivery && <DeliveryBlockedNotice delivery={delivery} />}
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <header className="space-y-2">
            <p className="text-xs font-semibold tracking-wide text-gray-600">
              MODULE {lesson.modulePosition} <span aria-hidden="true">·</span> LESSON{' '}
              {lesson.position}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <h1 id="teacher-lesson-title" className="text-2xl font-semibold text-brand-navy">
                {content?.title ?? lesson.title}
              </h1>
              <AudienceBadge lesson={lesson} />
              {lesson.taughtAt && <Badge variant="success">Taught</Badge>}
              {delivery && (
                <LessonReleaseButton
                  key={lesson.id}
                  deliveryId={id}
                  lesson={lesson}
                  disabled={isDeliveryBlocked(delivery)}
                />
              )}
            </div>
          </header>
          {body}
          {delivery && (
            <section
              aria-labelledby="lesson-taught-title"
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-3xl bg-white p-5 shadow-sm sm:px-8"
            >
              <div className="min-w-0 flex-1 basis-64">
                <h2 id="lesson-taught-title" className="text-base font-semibold text-brand-navy">
                  {lesson.taughtAt
                    ? 'This lesson was taught to the class'
                    : 'Finished teaching this lesson?'}
                </h2>
                <p className="mt-1 text-sm text-gray-600">
                  Only staff see this. It doesn’t release the lesson or change student progress.
                </p>
              </div>
              <LessonTaughtControl
                key={lesson.id}
                deliveryId={id}
                lesson={lesson}
                disabled={isDeliveryBlocked(delivery)}
              />
            </section>
          )}
        </div>
        <aside
          aria-label="Course outline"
          className="overflow-hidden rounded-[22px] border border-gray-200 bg-white"
        >
          <header className="bg-brand-teal px-5 py-4 text-brand-navy">
            <p className="text-xs font-medium">Course</p>
            <h2 className="text-lg leading-tight font-semibold">
              {delivery?.course.title ?? 'Course content'}
            </h2>
          </header>
          <ol className="divide-y divide-gray-200">
            {outline.modules.map((module) => (
              <li key={module.id} className="px-4 py-3">
                <p className="text-sm font-semibold">{module.title}</p>
                <ol className="mt-2 space-y-1">
                  {module.lessons.map((item) => (
                    <li key={item.id}>
                      <Link
                        to={PATHS.teacher.deliveryLesson(id, item.id)}
                        aria-current={item.id === lessonId ? 'page' : undefined}
                        className={`flex flex-wrap items-center gap-2 rounded-lg px-2 py-1.5 text-sm outline-none hover:bg-brand-side focus-visible:ring-4 focus-visible:ring-ring/40 ${
                          item.id === lessonId ? 'bg-brand-side font-semibold' : ''
                        }`}
                      >
                        <span className="min-w-0 flex-1">{item.title}</span>
                        {item.audience === 'TEACHER_ONLY' ? (
                          <Badge variant="neutral">Teacher only</Badge>
                        ) : (
                          !item.released && <Badge variant="warning">Not released</Badge>
                        )}
                      </Link>
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ol>
        </aside>
      </div>
      <nav
        aria-label="Lesson navigation"
        className="flex items-center justify-between gap-4 border-t border-gray-200 pt-4"
      >
        {previous ? (
          <ButtonLink to={PATHS.teacher.deliveryLesson(id, previous.id)} variant="secondary">
            <ChevronLeft className="size-4" aria-hidden="true" />
            Previous
          </ButtonLink>
        ) : (
          <Button type="button" variant="secondary" disabled>
            <ChevronLeft className="size-4" aria-hidden="true" />
            Previous
          </Button>
        )}
        {next ? (
          <ButtonLink to={PATHS.teacher.deliveryLesson(id, next.id)} variant="secondary">
            Next lesson
            <ChevronRight className="size-4" aria-hidden="true" />
          </ButtonLink>
        ) : (
          <Button type="button" variant="secondary" disabled>
            Next lesson
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        )}
      </nav>
    </section>
  );
}
