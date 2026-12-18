import type { ReactNode } from 'react';
import { ArrowRight, Award, BookOpen, ClipboardList, LockKeyhole } from 'lucide-react';
import { Link } from 'react-router';
import studentHero from '@/assets/student-hero.webp';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useSession } from '@/features/auth/queries';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import type { StudentLearningCourse } from '../model/types';
import type {
  StudentDashboardAssignment,
  StudentDashboardAssignments,
  StudentDashboardCourse,
  StudentDashboardRecentGrades,
} from '../model/dashboard-types';

function isRetryable(error: unknown) {
  if (!(error instanceof ApiError)) return true;
  return error.status === 0 || error.status >= 500 || error.status === 408 || error.status === 429;
}

export function StudentDashboardQueryError({
  error,
  label,
  onRetry,
}: {
  error: unknown;
  label: string;
  onRetry: () => void;
}) {
  if (error instanceof ApiError && error.status === 401) {
    return (
      <Alert variant="info">
        <span>
          Your session has expired.{' '}
          <Link
            to={PATHS.login}
            className="font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Sign in again
          </Link>{' '}
          to view {label}.
        </span>
      </Alert>
    );
  }

  if (error instanceof ApiError && error.status === 403) {
    return (
      <Alert>
        <span className="inline-flex items-center gap-2">
          <LockKeyhole className="size-4 shrink-0" aria-hidden="true" />
          {label} is unavailable for this account. Contact your school if you think this is a
          mistake.
        </span>
      </Alert>
    );
  }

  return (
    <div className="space-y-3">
      <Alert>
        We couldn&apos;t load {label}. {getErrorMessage(error)}
      </Alert>
      {isRetryable(error) && (
        <Button type="button" variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

function DashboardLoading({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      aria-busy="true"
      className="min-h-32 animate-pulse rounded-3xl bg-gray-100"
    />
  );
}

function DashboardCard({
  title,
  titleId,
  children,
}: {
  title: string;
  titleId: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={titleId}
      className="min-w-0 rounded-3xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <h3 id={titleId} className="text-base leading-snug font-semibold text-brand-navy">
        {title}
      </h3>
      {children}
    </section>
  );
}

function DashboardActionLink({
  to,
  children,
  accent = 'neutral',
}: {
  to: string;
  children: ReactNode;
  accent?: 'neutral' | 'coral' | 'yellow';
}) {
  const accentClasses = {
    neutral: 'bg-gray-100 hover:bg-gray-200',
    coral: 'bg-brand-coral hover:brightness-95',
    yellow: 'bg-brand-accent hover:brightness-95',
  } as const;

  return (
    <Link
      to={to}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-brand-navy outline-none transition-[filter,background-color] focus-visible:ring-4 focus-visible:ring-ring/40 ${accentClasses[accent]}`}
    >
      {children}
      <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
    </Link>
  );
}

function firstName(name: string | undefined) {
  return name?.trim().split(/\s+/)[0];
}

export function StudentDashboardHero({
  courses,
  isPending,
  isError,
}: {
  courses: StudentDashboardCourse[] | undefined;
  isPending: boolean;
  isError: boolean;
}) {
  const profile = useSession();
  const course = courses?.find((item) => item.state === 'IN_PROGRESS');
  const progress = course?.progressPercent ?? 0;
  const name = firstName(profile?.name);

  return (
    <section className="relative mt-3.5 flex min-h-52 flex-col justify-center overflow-visible rounded-[22px] bg-brand-teal px-5 py-6 text-brand-navy sm:min-h-56 sm:rounded-[28px] sm:px-9">
      <div className="relative z-10 w-full min-w-0 max-w-2xl lg:max-w-[calc(100%-250px)]">
        <h2 className="text-[22px] leading-tight font-semibold sm:text-[26px]">
          Welcome back{name ? `, ${name}` : ''}
        </h2>
        {isPending ? (
          <p role="status" className="mt-3 text-sm font-medium">
            Loading your course progress…
          </p>
        ) : isError && !courses ? (
          <p className="mt-3 max-w-lg text-sm font-medium">
            Your course progress is unavailable right now. The other dashboard sections are still
            available below.
          </p>
        ) : course ? (
          <Link
            to={
              course.nextLesson
                ? PATHS.student.lesson(course.deliveryId, course.nextLesson.lessonId)
                : PATHS.student.course(course.deliveryId)
            }
            aria-label={`Continue learning in ${course.courseTitle}, ${String(progress)}% of released lessons complete`}
            className="mt-5 inline-flex max-w-full items-center gap-3.5 rounded-[26px] bg-white py-2 pr-2 pl-2.5 shadow-lg outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-ring/60 motion-reduce:transition-none"
          >
            <span className="relative grid size-12.5 shrink-0 place-items-center">
              <svg
                className="absolute inset-0 size-12.5 -rotate-90"
                viewBox="0 0 50 50"
                role="img"
                aria-label={`${String(progress)}% progress through released lessons`}
              >
                <circle cx="25" cy="25" r="21" fill="none" stroke="#f5f5f5" strokeWidth="5" />
                <circle
                  cx="25"
                  cy="25"
                  r="21"
                  fill="none"
                  stroke="#ff6955"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={`${(progress * 1.3195).toFixed(1)} 200`}
                />
              </svg>
              <strong className="text-xs">{progress}%</strong>
            </span>
            <span className="grid min-w-0 pr-1.5 leading-snug">
              <span className="text-[11.5px] font-medium text-gray-600">
                {course.nextLesson
                  ? 'Continue with your next lesson'
                  : 'Continue where you left off'}
              </span>
              <strong className="wrap-break-word text-left text-[15px]">
                {course.nextLesson?.title ?? course.courseTitle}
              </strong>
              {course.nextLesson && (
                <span className="truncate text-xs text-gray-600">{course.courseTitle}</span>
              )}
            </span>
            <span className="grid size-10.5 shrink-0 place-items-center rounded-full bg-brand-coral">
              <ArrowRight className="size-5" aria-hidden="true" />
            </span>
          </Link>
        ) : courses?.length ? (
          <p className="mt-3 max-w-lg text-sm font-medium">
            {courses.every((item) => item.state === 'ACCESS_ENDED')
              ? 'Course access has ended. Ask your school about restoring access.'
              : 'You’re all caught up. Explore your courses and choose what to learn next.'}
          </p>
        ) : (
          <p className="mt-3 max-w-lg text-sm font-medium">
            Explore your courses and keep building something new.
          </p>
        )}
        {!isPending && !isError && !course && (
          <Link
            to={PATHS.student.courses}
            className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-ring/50"
          >
            Explore courses
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        )}
      </div>
      <img
        src={studentHero}
        alt=""
        width={620}
        height={652}
        className="pointer-events-none mx-auto mt-3 -mb-6.5 block h-44 w-auto opacity-90 lg:absolute lg:top-8 lg:right-8 lg:z-0 lg:m-0 lg:h-60 xl:right-12"
      />
    </section>
  );
}

function courseStateLabel(state: StudentDashboardCourse['state']) {
  if (state === 'ACCESS_ENDED') return 'Access ended';
  if (state === 'NOTHING_RELEASED') return 'Nothing released';
  if (state === 'UP_TO_DATE') return 'Completed';
  return 'In progress';
}

const DASHBOARD_COURSE_ACCENTS = [
  'bg-brand-coral',
  'bg-brand-sun',
  'bg-brand-teal',
  'bg-brand-tertiary',
] as const;

function DashboardCourseCard({
  course,
  details,
  accent,
  isNext,
}: {
  course: StudentDashboardCourse;
  details: StudentLearningCourse | undefined;
  accent: (typeof DASHBOARD_COURSE_ACCENTS)[number];
  isNext: boolean;
}) {
  const unavailable = course.state === 'ACCESS_ENDED';
  const cardClass =
    'flex min-h-80 min-w-0 flex-col overflow-hidden rounded-3xl border border-gray-200 bg-white text-left text-gray-900 shadow-sm outline-none transition-[box-shadow,transform] hover:-translate-y-1 hover:shadow-xl focus-visible:ring-4 focus-visible:ring-ring/50 motion-reduce:transition-none';
  const contents = (
    <>
      <div
        className={`relative grid h-32 shrink-0 place-items-center overflow-hidden ${accent} text-brand-navy ${unavailable ? 'grayscale' : ''}`}
      >
        <span
          aria-hidden="true"
          className="absolute -bottom-8 -left-7 size-28 rounded-full bg-white/30"
        />
        <span
          aria-hidden="true"
          className="absolute -right-6 -top-8 size-24 rounded-full bg-white/25"
        />
        <BookOpen className="relative size-11" aria-hidden="true" />
        {isNext && !unavailable && (
          <span className="absolute left-4 top-4 rounded-full bg-brand-navy px-3 py-1 text-xs font-semibold text-white shadow-sm">
            Up next
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 sm:p-5">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <h3 className="min-w-0 wrap-break-word text-base leading-snug font-semibold">
            {course.courseTitle}
          </h3>
          <span
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
              unavailable ? 'bg-gray-200 text-gray-700' : 'bg-teal-100 text-teal-900'
            }`}
          >
            {courseStateLabel(course.state)}
          </span>
        </div>
        {details?.course.description && (
          <p className="line-clamp-2 min-h-10 wrap-break-word text-[13px] text-gray-600">
            {details.course.description}
          </p>
        )}
        <p className="wrap-break-word text-xs font-medium text-gray-600">
          {course.deliveryLabel}
          {details?.academicYear ? ` · ${details.academicYear}` : ''}
        </p>
        <div className="mt-auto pt-2">
          {unavailable ? (
            <p className="text-sm text-gray-600">
              Progress is hidden while course access is unavailable.
            </p>
          ) : course.state === 'NOTHING_RELEASED' ? (
            <p className="text-sm text-gray-600">No lessons have been released yet.</p>
          ) : (
            <>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">
                <span>
                  {course.completedLessons} / {course.releasedLessons} released lessons completed
                </span>
                <strong className="text-sm text-gray-900">{course.progressPercent}%</strong>
              </div>
              <div
                role="progressbar"
                aria-label={`${course.courseTitle} released lesson progress`}
                aria-valuenow={course.progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2 overflow-hidden rounded-full bg-gray-100"
              >
                <span
                  className="block h-full rounded-full bg-brand-teal"
                  style={{ width: `${String(course.progressPercent)}%` }}
                />
              </div>
            </>
          )}
        </div>
        <div className="mt-1 flex min-w-0 items-center justify-between gap-2 border-t border-gray-200 pt-3 text-xs">
          <span className="min-w-0 wrap-break-word text-gray-600">
            {unavailable
              ? 'Ask your school about access.'
              : course.nextLesson
                ? `Next: ${course.nextLesson.title}`
                : course.releasedLessons === 1
                  ? '1 released lesson'
                  : `${String(course.releasedLessons)} released lessons`}
          </span>
          <strong className="inline-flex shrink-0 items-center gap-1.5 text-gray-900">
            {unavailable
              ? 'Unavailable'
              : course.state === 'UP_TO_DATE'
                ? 'View course'
                : 'Continue learning'}
            {!unavailable && <ArrowRight className="size-4" aria-hidden="true" />}
          </strong>
        </div>
      </div>
    </>
  );

  return unavailable ? (
    <article
      aria-disabled="true"
      className={`${cardClass} cursor-not-allowed border-dashed bg-gray-50`}
    >
      {contents}
    </article>
  ) : (
    <Link
      to={PATHS.student.course(course.deliveryId)}
      aria-label={`${course.state === 'UP_TO_DATE' ? 'View' : 'Continue learning in'} ${course.courseTitle}`}
      className={cardClass}
    >
      {contents}
    </Link>
  );
}

export function StudentDashboardCourses({
  courses,
  isPending,
  isError,
  error,
  onRetry,
  details,
  detailsPending,
  detailsError,
  onRetryDetails,
}: {
  courses: StudentDashboardCourse[] | undefined;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  details: StudentLearningCourse[] | undefined;
  detailsPending: boolean;
  detailsError: unknown;
  onRetryDetails: () => void;
}) {
  const detailsByDelivery = new Map(details?.map((course) => [course.deliveryId, course]));
  const nextCourseId = courses?.find((course) => course.state === 'IN_PROGRESS')?.deliveryId;

  return (
    <section aria-labelledby="student-courses-heading" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="student-courses-heading" className="text-lg font-semibold">
          My courses
        </h2>
        <Link
          to={PATHS.student.courses}
          className="rounded-lg text-sm font-medium text-gray-900 underline decoration-brand-coral decoration-2 underline-offset-4 outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
        >
          See all courses
        </Link>
      </div>
      {isPending ? (
        <DashboardLoading label="Loading your dashboard courses" />
      ) : isError && !courses ? (
        <StudentDashboardQueryError error={error} label="your courses" onRetry={onRetry} />
      ) : (
        <>
          {isError && (
            <StudentDashboardQueryError error={error} label="your courses" onRetry={onRetry} />
          )}
          {courses?.length ? (
            <>
              {detailsError && (
                <StudentDashboardQueryError
                  error={detailsError}
                  label="course descriptions and academic year details"
                  onRetry={onRetryDetails}
                />
              )}
              {detailsPending && (
                <p role="status" className="text-sm text-gray-600">
                  Loading course descriptions and academic year details…
                </p>
              )}
              <div className="grid min-w-0 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {courses.map((course, index) => (
                  <DashboardCourseCard
                    key={course.deliveryId}
                    course={course}
                    details={detailsByDelivery.get(course.deliveryId)}
                    accent={DASHBOARD_COURSE_ACCENTS[index % DASHBOARD_COURSE_ACCENTS.length]}
                    isNext={course.deliveryId === nextCourseId}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="grid justify-items-center gap-3 rounded-3xl border border-dashed border-gray-200 px-6 py-12 text-center">
              <span className="grid size-14 place-items-center rounded-full bg-yellow-100 text-gray-900">
                <BookOpen className="size-7" aria-hidden="true" />
              </span>
              <h3 className="text-lg font-semibold">No courses available</h3>
              <p className="max-w-md text-sm text-gray-600">
                You are not currently enrolled in any courses. If you expected one, ask your
                teacher.
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function assignmentStatusLabel(assignment: StudentDashboardAssignment) {
  if (assignment.status === 'OVERDUE') return 'Overdue';
  if (assignment.status === 'DUE_SOON') return 'Due soon';
  return 'Pending';
}

function assignmentStatusColor(status: StudentDashboardAssignment['status']) {
  if (status === 'OVERDUE') return 'bg-brand-coral';
  if (status === 'DUE_SOON') return 'bg-brand-accent';
  return 'bg-brand-teal';
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
}

function AssignmentOverview({ data }: { data: StudentDashboardAssignments }) {
  const statusCounts = data.items.reduce(
    (counts, item) => {
      counts[item.status] += 1;
      return counts;
    },
    { OVERDUE: 0, DUE_SOON: 0, PENDING: 0 },
  );

  return (
    <>
      <p className="mt-1 text-sm text-gray-600">
        {data.total.toLocaleString()} unsubmitted {data.total === 1 ? 'assignment' : 'assignments'}
      </p>
      {data.total === 0 && data.items.length === 0 ? (
        <p className="mt-5 rounded-2xl bg-teal-50 p-4 text-sm text-teal-900">
          You’re all caught up. No unsubmitted assignments.
        </p>
      ) : data.items.length === 0 ? (
        <p className="mt-5 rounded-2xl bg-gray-50 p-4 text-sm text-gray-700">
          The dashboard reports {data.total} unsubmitted assignments, but no assignment details were
          returned.
        </p>
      ) : (
        <>
          <p className="mt-4 text-xs text-gray-600">
            {data.total >= data.items.length
              ? `Showing ${String(data.items.length)} of ${String(data.total)} total; the dashboard list is limited to 10 items.`
              : `The dashboard returned ${String(data.items.length)} item details but reported ${String(data.total)} total.`}
          </p>
          <div
            role="img"
            aria-label={`Status mix among ${String(data.items.length)} returned assignments: ${String(statusCounts.OVERDUE)} overdue, ${String(statusCounts.DUE_SOON)} due soon, ${String(statusCounts.PENDING)} pending`}
            className="mt-4 flex h-4 gap-1 overflow-hidden rounded-full bg-gray-100"
          >
            {(['OVERDUE', 'DUE_SOON', 'PENDING'] as const).map((status) =>
              statusCounts[status] > 0 ? (
                <span
                  key={status}
                  aria-hidden="true"
                  className={`h-full rounded-full ${assignmentStatusColor(status)}`}
                  style={{ flexBasis: 0, flexGrow: statusCounts[status] }}
                />
              ) : null,
            )}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {(
              [
                ['OVERDUE', 'Overdue'],
                ['DUE_SOON', 'Due soon'],
                ['PENDING', 'Pending'],
              ] as const
            ).map(([status, label]) => (
              <div
                key={status}
                className={`min-w-0 rounded-2xl px-2 py-3 text-center sm:px-3 ${
                  status === 'OVERDUE'
                    ? 'bg-coral-100'
                    : status === 'DUE_SOON'
                      ? 'bg-yellow-100'
                      : 'bg-teal-100'
                }`}
              >
                <strong className="block text-xl leading-tight text-brand-navy">
                  {statusCounts[status]}
                </strong>
                <span className="mt-1 block wrap-break-word text-[11px] leading-snug text-gray-600">
                  Returned {label.toLowerCase()}
                </span>
              </div>
            ))}
          </div>
          <ul className="mt-4 space-y-2">
            {data.items.map((assignment) => {
              const dueDate = formatDate(assignment.dueAt);
              return (
                <li key={`${assignment.deliveryId}-${assignment.assignmentId}`}>
                  <Link
                    to={PATHS.student.assignment(assignment.deliveryId, assignment.assignmentId)}
                    aria-label={`Open ${assignment.title}, ${assignmentStatusLabel(assignment)}, due ${dueDate}`}
                    className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-gray-200 p-3 outline-none transition-colors hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-ring/40"
                  >
                    <span className="min-w-0">
                      <strong className="block wrap-break-word text-sm leading-snug">
                        {assignment.title}
                      </strong>
                      <span className="mt-1 block wrap-break-word text-xs text-gray-600">
                        {assignment.courseTitle} · {assignmentStatusLabel(assignment)} · Due{' '}
                        {dueDate}
                      </span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-gray-600" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div className="mt-4">
        <DashboardActionLink to={PATHS.student.assignments}>
          View all assignments
        </DashboardActionLink>
      </div>
    </>
  );
}

function RecentGradesOverview({ data }: { data: StudentDashboardRecentGrades }) {
  const average =
    data.items.length > 0
      ? data.items.reduce((total, item) => total + item.gradePercent, 0) / data.items.length
      : null;
  const gradeChartColumnWidth = 104;

  return (
    <>
      {average === null ? (
        <p className="mt-5 rounded-2xl bg-gray-50 p-4 text-sm text-gray-700">
          No recent graded work is available.
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-gray-600">
            Average of{' '}
            {data.items.length === 1
              ? 'this recent grade'
              : `these ${String(data.items.length)} recent grades`}
            :{' '}
            <strong className="text-brand-navy">
              {new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(average)}%
            </strong>
          </p>
          <figure className="mt-5 min-w-0">
            <div
              role="img"
              aria-label={`Recent grade chart: ${data.items
                .map((grade) => `${grade.assignmentTitle}, ${String(grade.gradePercent)} percent`)
                .join('; ')}`}
              className={`grid w-full min-w-0 items-end gap-2 border-b border-gray-200 px-1 pb-2 ${
                data.items.length <= 2 ? 'ml-0 mr-auto' : 'mx-auto'
              }`}
              style={{
                gridTemplateColumns: `repeat(${String(data.items.length)}, minmax(0, 1fr))`,
                ...(data.items.length <= 2
                  ? {
                      maxWidth: `${String(data.items.length * gradeChartColumnWidth + (data.items.length - 1) * 8)}px`,
                    }
                  : {}),
              }}
            >
              {data.items.map((grade) => (
                <div
                  key={grade.submissionId}
                  aria-hidden="true"
                  className="flex min-w-0 flex-col items-center gap-2"
                  title={`${grade.assignmentTitle}: ${String(grade.gradePercent)}%`}
                >
                  <strong className="text-xs text-brand-navy">{String(grade.gradePercent)}%</strong>
                  <div className="flex h-28 w-full justify-center overflow-hidden bg-gray-100">
                    <span
                      className={`mt-auto block w-12 max-w-full rounded-t-xl ${gradeBarColor(grade.gradePercent)}`}
                      style={{ height: `${String(grade.gradePercent)}%` }}
                    />
                  </div>
                  <span
                    title={grade.assignmentTitle}
                    className="block w-full truncate text-center text-[10px] leading-tight text-gray-600"
                  >
                    {grade.assignmentTitle}
                  </span>
                </div>
              ))}
            </div>
          </figure>
          <ul aria-label="Grade score ranges" className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
            {[
              ['bg-brand-teal', '85%+'],
              ['bg-brand-accent', '60–84%'],
              ['bg-brand-tertiary', 'Below 60%'],
            ].map(([color, label]) => (
              <li key={label} className="inline-flex items-center gap-2 text-xs text-gray-600">
                <span aria-hidden="true" className={`size-2.5 rounded-full ${color}`} />
                {label}
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="mt-4">
        <DashboardActionLink to={PATHS.student.grades}>View all grades</DashboardActionLink>
      </div>
    </>
  );
}

function gradeBarColor(gradePercent: number) {
  if (gradePercent >= 85) return 'bg-brand-teal';
  if (gradePercent >= 60) return 'bg-brand-accent';
  return 'bg-brand-tertiary';
}

function ReleasedLessonProgress({ courses }: { courses: StudentDashboardCourse[] }) {
  const visibleCourses = courses.filter((course) => course.state !== 'ACCESS_ENDED');
  const releasedLessons = visibleCourses.reduce(
    (total, course) => total + course.releasedLessons,
    0,
  );
  const completedLessons = visibleCourses.reduce(
    (total, course) => total + course.completedLessons,
    0,
  );
  const percent =
    releasedLessons > 0 ? Math.round((completedLessons / releasedLessons) * 100) : null;

  return (
    <>
      {percent === null ? (
        <p className="mt-5 rounded-2xl bg-gray-50 p-4 text-sm text-gray-700">
          No released lessons are available to measure progress yet.
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-gray-600">
            {completedLessons} of {releasedLessons} released lessons completed
          </p>
          <div className="mt-5 grid justify-items-center">
            <div
              role="progressbar"
              aria-label="Released lesson progress"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="relative grid size-36 place-items-center rounded-full"
              style={{
                background: `conic-gradient(var(--color-brand-teal) ${String(percent * 3.6)}deg, #f3f4f6 0deg)`,
              }}
            >
              <span className="grid size-28 place-items-center rounded-full bg-white text-2xl font-bold text-brand-navy">
                {percent}%
              </span>
            </div>
          </div>
        </>
      )}
      {visibleCourses.length > 0 && (
        <ul className="mt-5 space-y-4">
          {visibleCourses.map((course, index) => (
            <li key={course.deliveryId} className="min-w-0">
              <div className="mb-1.5 flex min-w-0 items-center justify-between gap-3 text-sm">
                <span className="min-w-0 wrap-break-word text-gray-700">{course.courseTitle}</span>
                {course.state === 'NOTHING_RELEASED' ? (
                  <span className="shrink-0 text-xs text-gray-600">No lessons released</span>
                ) : (
                  <strong className="shrink-0 text-brand-navy">
                    {String(course.progressPercent)}%
                  </strong>
                )}
              </div>
              {course.state !== 'NOTHING_RELEASED' && (
                <div
                  role="progressbar"
                  aria-label={`${course.courseTitle} released lesson progress`}
                  aria-valuenow={course.progressPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2.5 overflow-hidden rounded-full bg-gray-100"
                >
                  <span
                    className={`block h-full rounded-full ${DASHBOARD_COURSE_ACCENTS[index % DASHBOARD_COURSE_ACCENTS.length]}`}
                    style={{ width: `${String(course.progressPercent)}%` }}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function StudentDashboardSummaryCards({
  assignments,
  assignmentsError,
  onRetryAssignments,
  grades,
  gradesError,
  onRetryGrades,
}: {
  assignments: StudentDashboardAssignments | undefined;
  assignmentsError: unknown;
  onRetryAssignments: () => void;
  grades: StudentDashboardRecentGrades | undefined;
  gradesError: unknown;
  onRetryGrades: () => void;
}) {
  const latestGrade = grades?.items[0];
  const assignmentCount = assignments?.total;

  return (
    <section
      aria-label="Assignment and grade summaries"
      className="grid min-w-0 gap-4 lg:grid-cols-2"
    >
      <div className="min-w-0 rounded-3xl border border-gray-200 border-l-4 border-l-brand-coral bg-white p-5 shadow-sm transition-shadow hover:shadow-md sm:p-6">
        <div className="flex min-w-0 flex-wrap items-center gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-coral text-brand-navy">
            <ClipboardList className="size-6" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            {assignmentsError && !assignments ? (
              <StudentDashboardQueryError
                error={assignmentsError}
                label="your assignment summary"
                onRetry={onRetryAssignments}
              />
            ) : assignments ? (
              <>
                <h2 className="wrap-break-word text-base leading-snug font-semibold">
                  {assignmentCount === 0 && assignments.items.length === 0
                    ? 'You’re all caught up'
                    : assignmentCount === 0
                      ? 'Assignment details returned'
                      : `${String(assignments.total)} assignment${assignments.total === 1 ? '' : 's'} need attention`}
                </h2>
                <p className="mt-1 text-sm text-gray-600">
                  Total unsubmitted assignments across your courses.
                </p>
              </>
            ) : (
              <p role="status" className="text-sm text-gray-600">
                Loading assignment summary…
              </p>
            )}
          </div>
          {assignments && (
            <DashboardActionLink to={PATHS.student.assignments} accent="coral">
              Check assignments
            </DashboardActionLink>
          )}
        </div>
      </div>
      <div className="min-w-0 rounded-3xl border border-gray-200 border-l-4 border-l-brand-accent bg-white p-5 shadow-sm transition-shadow hover:shadow-md sm:p-6">
        <div className="flex min-w-0 flex-wrap items-center gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-accent text-brand-navy">
            <Award className="size-6" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            {gradesError && !grades ? (
              <StudentDashboardQueryError
                error={gradesError}
                label="your recent grades"
                onRetry={onRetryGrades}
              />
            ) : grades ? (
              <>
                <h2 className="wrap-break-word text-base leading-snug font-semibold">
                  {grades.items.length
                    ? `${String(grades.items.length)} recent ${grades.items.length === 1 ? 'grade' : 'grades'}`
                    : 'No recent grades yet'}
                </h2>
                <p className="mt-1 wrap-break-word text-sm text-gray-600">
                  {latestGrade
                    ? `Latest: ${latestGrade.assignmentTitle} · ${String(latestGrade.gradePercent)}%`
                    : 'Graded work will appear here when available.'}
                </p>
              </>
            ) : (
              <p role="status" className="text-sm text-gray-600">
                Loading recent grades…
              </p>
            )}
          </div>
          {grades && (
            <DashboardActionLink to={PATHS.student.grades} accent="yellow">
              View grades
            </DashboardActionLink>
          )}
        </div>
      </div>
    </section>
  );
}

export function StudentDashboardOverview({
  assignments,
  assignmentsError,
  onRetryAssignments,
  grades,
  gradesError,
  onRetryGrades,
  courses,
  coursesError,
  onRetryCourses,
}: {
  assignments: StudentDashboardAssignments | undefined;
  assignmentsError: unknown;
  onRetryAssignments: () => void;
  grades: StudentDashboardRecentGrades | undefined;
  gradesError: unknown;
  onRetryGrades: () => void;
  courses: StudentDashboardCourse[] | undefined;
  coursesError: unknown;
  onRetryCourses: () => void;
}) {
  return (
    <section aria-labelledby="student-overview-heading" className="space-y-4">
      <h2 id="student-overview-heading" className="text-lg font-semibold">
        Your overview
      </h2>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <DashboardCard title="Assignments to do" titleId="student-overview-assignments-title">
          {assignmentsError && !assignments ? (
            <div className="mt-4">
              <StudentDashboardQueryError
                error={assignmentsError}
                label="your assignments"
                onRetry={onRetryAssignments}
              />
            </div>
          ) : assignments ? (
            <AssignmentOverview data={assignments} />
          ) : (
            <div className="mt-4">
              <DashboardLoading label="Loading assignment overview" />
            </div>
          )}
        </DashboardCard>
        <DashboardCard title="Recent grades" titleId="student-overview-grades-title">
          {gradesError && !grades ? (
            <div className="mt-4">
              <StudentDashboardQueryError
                error={gradesError}
                label="your recent grades"
                onRetry={onRetryGrades}
              />
            </div>
          ) : grades ? (
            <RecentGradesOverview data={grades} />
          ) : (
            <div className="mt-4">
              <DashboardLoading label="Loading recent grades overview" />
            </div>
          )}
        </DashboardCard>
        <DashboardCard title="Overall progress" titleId="student-overview-progress-title">
          {coursesError && !courses ? (
            <div className="mt-4">
              <StudentDashboardQueryError
                error={coursesError}
                label="your course progress"
                onRetry={onRetryCourses}
              />
            </div>
          ) : courses ? (
            courses.length ? (
              <ReleasedLessonProgress courses={courses} />
            ) : (
              <p className="mt-5 rounded-2xl bg-gray-50 p-4 text-sm text-gray-700">
                No courses are available to measure progress.
              </p>
            )
          ) : (
            <div className="mt-4">
              <DashboardLoading label="Loading overall progress" />
            </div>
          )}
        </DashboardCard>
      </div>
    </section>
  );
}
