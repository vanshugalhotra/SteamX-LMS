import { ArrowRight, BookOpen } from 'lucide-react';
import { Link } from 'react-router';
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
}: {
  course?: StudentLearningCourse;
  name?: string;
  allCoursesInactive: boolean;
}) {
  const firstName = name?.trim().split(/\s+/)[0];
  const progress = course ? getCourseProgress(course) : 0;

  return (
    <section className="relative overflow-hidden rounded-3xl bg-brand-teal px-5 py-6 text-brand-navy sm:px-8 sm:py-8">
      <div className="relative z-10 max-w-2xl">
        <h2 className="text-2xl leading-tight font-semibold sm:text-[26px]">
          Welcome back{firstName ? `, ${firstName}` : ''}
        </h2>
        {course ? (
          <div className="mt-5">
            <Link
              to={PATHS.student.course(course.deliveryId)}
              aria-label={`Continue learning in ${course.course.title}, ${String(progress)}% complete`}
              className="inline-flex max-w-full items-center gap-3 rounded-full bg-white p-2 pr-4 shadow-lg outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-ring/60"
            >
              <span className="relative grid size-12 shrink-0 place-items-center">
                <svg
                  className="absolute inset-0 size-12 -rotate-90"
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                >
                  <circle cx="24" cy="24" r="20" fill="none" stroke="#f1f1f4" strokeWidth="4" />
                  <circle
                    cx="24"
                    cy="24"
                    r="20"
                    fill="none"
                    stroke="#ff6955"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={`${(progress * 1.2566).toFixed(1)} 126`}
                  />
                </svg>
                <strong className="text-xs">{progress}%</strong>
              </span>
              <span className="grid min-w-0 leading-tight">
                <span className="text-[11px] text-gray-600">Continue learning</span>
                <strong className="truncate text-sm">{course.course.title}</strong>
              </span>
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-coral">
                <ArrowRight className="size-5" aria-hidden="true" />
              </span>
            </Link>
            <p className="mt-4 text-sm font-medium">Pick up your learning with an active course.</p>
          </div>
        ) : (
          <p className="mt-3 max-w-lg text-sm font-medium">
            {allCoursesInactive
              ? 'All course access is currently unavailable. Ask your school to renew the subscription.'
              : 'Explore your courses and keep building something new.'}
          </p>
        )}
      </div>
      <BookOpen
        className="absolute -right-5 -bottom-7 hidden size-48 rotate-12 text-white/30 sm:block"
        aria-hidden="true"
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
  const hasInactiveCourses = courses?.some((course) => !course.subscriptionActive) ?? false;
  const allCoursesInactive = Boolean(
    courses?.length && !courses.some((course) => course.subscriptionActive),
  );

  return (
    <section className="space-y-6" aria-labelledby="student-dashboard-title">
      <h1 id="student-dashboard-title" className="text-[22px] font-semibold">
        Dashboard
      </h1>
      {coursesQuery.isPending ? (
        <div
          role="status"
          aria-label="Loading your dashboard"
          className="h-48 animate-pulse rounded-3xl bg-gray-100"
        />
      ) : coursesQuery.isError ? null : (
        <DashboardHero
          course={activeCourse}
          name={profile?.name}
          allCoursesInactive={allCoursesInactive}
        />
      )}
      <section aria-labelledby="student-courses-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h2 id="student-courses-heading" className="text-lg font-semibold">
              My courses
            </h2>
            <p className="text-xs text-gray-600">Your enrolled courses and learning progress.</p>
          </div>
          <Link
            to={PATHS.student.courses}
            className="rounded-lg text-sm font-medium text-gray-900 underline decoration-brand-coral decoration-2 underline-offset-4 outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
          >
            See all courses
          </Link>
        </div>
        {hasInactiveCourses && <InactiveCourseNotice />}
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
