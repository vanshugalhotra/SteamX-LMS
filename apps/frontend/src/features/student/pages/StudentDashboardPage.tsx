import { ArrowRight, RotateCw } from 'lucide-react';
import { Link } from 'react-router';
import studentHero from '@/assets/student-hero.webp';
import { useSession } from '@/features/auth/queries';
import { PATHS } from '@/lib/paths';
import type { StudentLearningCourse } from '../model/types';
import { useStudentCourses } from '../queries';
import { getCourseProgress } from '../model/course-progress';
import { InactiveCourseNotice } from '../components/InactiveCourseNotice';
import { StudentCourseList } from '../components/StudentCourseList';

function DashboardHero({
  course,
  name,
  allCoursesInactive,
  isError,
  onRetry,
}: {
  course?: StudentLearningCourse;
  name?: string;
  allCoursesInactive: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  const firstName = name?.trim().split(/\s+/)[0];
  const progress = course ? getCourseProgress(course) : 0;

  return (
    <section className="relative mt-3.5 flex min-h-47.5 flex-col justify-center rounded-[22px] bg-brand-teal px-5 py-6 text-brand-navy sm:rounded-[28px] sm:px-9 sm:py-6.5">
      <div className="relative z-10 w-full max-w-130 lg:max-w-[calc(100%-250px)] xl:max-w-130">
        <h2 className="text-[22px] leading-tight font-semibold sm:text-[26px]">
          Welcome back{firstName ? `, ${firstName}` : ''}
        </h2>
        {isError ? (
          <div role="alert" className="mt-3">
            <p className="text-sm font-medium">
              We couldn’t load your courses. Check your connection, then try again.
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-brand-coral px-5 py-2.5 text-sm font-semibold outline-none focus-visible:ring-4 focus-visible:ring-ring/60"
            >
              <RotateCw className="size-4" aria-hidden="true" />
              Try again
            </button>
          </div>
        ) : course ? (
          <Link
            to={PATHS.student.course(course.deliveryId)}
            aria-label={`Continue learning in ${course.course.title}, ${String(progress)}% complete`}
            className="mt-5 inline-flex max-w-full items-center gap-3.5 rounded-[26px] bg-white py-2 pr-2 pl-2.5 shadow-lg outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-ring/60"
          >
            <span className="relative grid size-12.5 shrink-0 place-items-center">
              <svg
                className="absolute inset-0 size-12.5 -rotate-90"
                viewBox="0 0 50 50"
                aria-hidden="true"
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
                Continue where you left off
              </span>
              <strong className="truncate text-[15px]">{course.course.title}</strong>
            </span>
            <span className="grid size-10.5 shrink-0 place-items-center rounded-full bg-brand-coral">
              <ArrowRight className="size-5" aria-hidden="true" />
            </span>
          </Link>
        ) : (
          <p className="mt-3 max-w-lg text-sm font-medium">
            {allCoursesInactive
              ? 'All course access is currently unavailable. Ask your school to renew the subscription.'
              : 'Explore your courses and keep building something new.'}
          </p>
        )}
      </div>
      <img
        src={studentHero}
        alt=""
        width={620}
        height={652}
        className="pointer-events-none mx-auto mt-3 -mb-6.5 block h-50 w-auto lg:absolute lg:right-12 lg:bottom-0 lg:m-0 lg:h-[calc(100%+48px)]"
      />
    </section>
  );
}

export function StudentDashboardPage() {
  const coursesQuery = useStudentCourses();
  const profile = useSession();
  const courses = coursesQuery.data?.items;
  const activeCourse =
    courses?.find(
      (course) => course.subscriptionActive && course.completedLessons < course.totalLessons,
    ) ?? courses?.find((course) => course.subscriptionActive);
  const allCoursesInactive = Boolean(
    courses?.length && !courses.some((course) => course.subscriptionActive),
  );

  return (
    <section aria-labelledby="student-dashboard-title">
      <h1 id="student-dashboard-title" className="text-[22px] font-semibold">
        Dashboard
      </h1>
      {coursesQuery.isPending ? (
        <div
          role="status"
          aria-label="Loading your dashboard"
          className="mt-3.5 h-48 animate-pulse rounded-[28px] bg-gray-100"
        />
      ) : (
        <DashboardHero
          course={activeCourse}
          name={profile?.name}
          allCoursesInactive={allCoursesInactive}
          isError={coursesQuery.isError}
          onRetry={() => void coursesQuery.refetch()}
        />
      )}
      <section aria-labelledby="student-courses-heading" className="mt-8 space-y-4">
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
        {allCoursesInactive && <InactiveCourseNotice />}
        <StudentCourseList
          courses={courses}
          isPending={coursesQuery.isPending}
          isError={coursesQuery.isError}
          onRetry={() => void coursesQuery.refetch()}
          loadingLabel="Loading your courses"
        />
      </section>
    </section>
  );
}
