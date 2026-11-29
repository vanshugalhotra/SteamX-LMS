import { ArrowRight, BookOpen, LockKeyhole } from 'lucide-react';
import { Link } from 'react-router';
import { getCourseAccent } from '@/lib/course-accent';
import { PATHS } from '@/lib/paths';
import { getCourseProgress } from '../model/course-progress';
import type { StudentLearningCourse } from '../model/types';

function CourseCardContent({ course }: { course: StudentLearningCourse }) {
  const progress = getCourseProgress(course);
  const unavailable = !course.subscriptionActive;
  const complete = course.totalLessons > 0 && course.completedLessons >= course.totalLessons;

  return (
    <>
      <div
        className={`relative grid h-32 place-items-center overflow-hidden ${getCourseAccent(course.course.id)} ${unavailable ? 'grayscale' : ''}`}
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
        {unavailable && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-brand-sun px-3 py-1 text-xs font-semibold text-brand-navy">
            <LockKeyhole className="size-3.5" aria-hidden="true" />
            Access unavailable
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base leading-snug font-semibold">{course.course.title}</h3>
          <span
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
              unavailable ? 'bg-gray-200 text-gray-600' : 'bg-teal-100 text-teal-900'
            }`}
          >
            {unavailable ? 'Subscription inactive' : complete ? 'Completed' : 'Subscription active'}
          </span>
        </div>
        {course.course.description && (
          <p className="line-clamp-2 min-h-10 text-[13px] text-gray-600">
            {course.course.description}
          </p>
        )}
        <p className="text-xs font-medium text-gray-600">
          {course.label} · {course.academicYear}
        </p>
        <div className="mt-auto pt-2">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-gray-600">
            <span>
              {course.completedLessons} / {course.totalLessons} lessons completed
            </span>
            <strong className="text-sm text-gray-900">{progress}%</strong>
          </div>
          <div
            role="progressbar"
            aria-label={`${course.course.title} progress`}
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 overflow-hidden rounded-full bg-gray-100"
          >
            <span
              className={`block h-full rounded-full ${unavailable ? 'bg-gray-400' : 'bg-brand-teal'}`}
              style={{ width: `${String(progress)}%` }}
            />
          </div>
        </div>
        <div className="mt-1 flex items-center justify-between gap-2 border-t border-gray-200 pt-3 text-xs">
          {unavailable ? (
            <span className="text-gray-600">
              Subscription inactive. Ask your school to renew it.
            </span>
          ) : (
            <span className="text-gray-600">{course.totalLessons} lessons</span>
          )}
          <strong className="inline-flex shrink-0 items-center gap-1.5 text-gray-900">
            {unavailable ? 'Unavailable' : complete ? 'View course' : 'Continue learning'}
            {!unavailable && <ArrowRight className="size-4" aria-hidden="true" />}
          </strong>
        </div>
      </div>
    </>
  );
}

export function StudentCourseCard({ course }: { course: StudentLearningCourse }) {
  const className =
    'flex min-h-80 flex-col overflow-hidden rounded-3xl border border-gray-200 bg-white text-left text-gray-900 transition-[box-shadow,transform] hover:shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/50 motion-reduce:transition-none';

  if (!course.subscriptionActive) {
    return (
      <article
        aria-disabled="true"
        className={`${className} cursor-not-allowed border-dashed bg-gray-50`}
      >
        <CourseCardContent course={course} />
      </article>
    );
  }

  return (
    <Link
      to={PATHS.student.course(course.deliveryId)}
      aria-label={`${course.completedLessons >= course.totalLessons && course.totalLessons > 0 ? 'View' : 'Continue learning in'} ${course.course.title}`}
      className={className}
    >
      <CourseCardContent course={course} />
    </Link>
  );
}
