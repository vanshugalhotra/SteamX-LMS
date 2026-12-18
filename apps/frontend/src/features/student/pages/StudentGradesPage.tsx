import { useCallback, useMemo, useState } from 'react';
import {
  AsyncSelect,
  type AsyncOption,
  type AsyncSearchResult,
} from '@/components/ui/async-select';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { useSession } from '@/features/auth/queries';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage } from '@/lib/api-errors';
import { getCourseAccent } from '@/lib/course-accent';
import { PATHS } from '@/lib/paths';
import type { StudentLearningCourse } from '../model/types';
import { makeStudentGradeRows } from '../model/grade-history';
import { StudentGradeResults } from '../components/StudentGradeResults';
import { StudentGradeSummary } from '../components/StudentGradeSummary';
import { useAllStudentCourses, useStudentGradeHistory } from '../queries';

function isApiStatus(error: unknown, status: number) {
  return error instanceof ApiError && error.status === status;
}

function courseSearchText(course: StudentLearningCourse) {
  return `${course.course.title} ${course.label} ${course.academicYear}`.toLowerCase();
}

const EMPTY_COURSES: StudentLearningCourse[] = [];

function CourseAccessError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  if (isApiStatus(error, 401)) {
    return (
      <div className="space-y-3">
        <Alert>Your session has ended. Sign in again to view your grades.</Alert>
        <ButtonLink to={PATHS.login}>Sign in</ButtonLink>
      </div>
    );
  }
  if (isApiStatus(error, 403)) {
    return (
      <div className="space-y-3">
        <Alert>
          Grade access is unavailable. This course subscription may be inactive or expired. Choose
          another active course above if you are enrolled in one.
        </Alert>
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }
  if (isApiStatus(error, 404)) {
    return (
      <div className="space-y-3">
        <Alert>This delivery is no longer available. Choose another active course above.</Alert>
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <Alert>{`We couldn't load grades. ${getErrorMessage(error)}`}</Alert>
      <Button variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

export function StudentGradesPage() {
  const coursesQuery = useAllStudentCourses();
  const profile = useSession();
  const courses = coursesQuery.data ?? EMPTY_COURSES;
  const [selectedDeliveryId, setSelectedDeliveryId] = useState('');
  const selectedCourse =
    courses.find((course) => course.deliveryId === selectedDeliveryId) ??
    courses.find((course) => course.subscriptionActive) ??
    courses.at(0);
  const selectedDelivery = selectedCourse?.deliveryId ?? '';
  const historyQuery = useStudentGradeHistory(
    selectedDelivery,
    selectedCourse?.subscriptionActive === true,
  );
  const gradeRows = useMemo(
    () =>
      historyQuery.data
        ? makeStudentGradeRows(historyQuery.data.assignments, historyQuery.data.grades)
        : [],
    [historyQuery.data],
  );

  const searchCourses = useCallback(
    (search: string): AsyncSearchResult => {
      const normalized = search.trim().toLowerCase();
      const options: AsyncOption[] = courses
        .filter((course) => !normalized || courseSearchText(course).includes(normalized))
        .map((course) => ({
          value: course.deliveryId,
          label: course.course.title,
          description: `${course.label} · ${course.academicYear} · ${
            course.subscriptionActive ? 'Active' : 'Inactive'
          }`,
        }));
      return {
        options,
        isPending: coursesQuery.isPending,
        isError: coursesQuery.isError,
      };
    },
    [courses, coursesQuery.isError, coursesQuery.isPending],
  );

  return (
    <section className="space-y-5" aria-labelledby="student-grades-title">
      <header>
        <h1
          id="student-grades-title"
          tabIndex={-1}
          className="text-[22px] font-semibold sm:text-2xl"
        >
          Grades
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Your marks and teacher feedback for each course.
        </p>
      </header>

      {coursesQuery.isPending ? (
        <div role="status" aria-label="Loading courses" className="space-y-3">
          <span className="sr-only">Loading your enrolled courses</span>
          <div className="h-12 max-w-lg animate-pulse rounded-xl bg-gray-100 motion-reduce:animate-none" />
          <div className="h-32 animate-pulse rounded-3xl bg-gray-100 motion-reduce:animate-none" />
        </div>
      ) : coursesQuery.isError ? (
        <CourseAccessError
          error={coursesQuery.error}
          onRetry={() => {
            void coursesQuery.refetch();
          }}
        />
      ) : !selectedCourse ? (
        <div className="rounded-2xl border border-dashed border-gray-300 px-5 py-10 text-center">
          <h2 className="font-semibold text-gray-900">No enrolled courses</h2>
          <p className="mt-1 text-sm text-gray-600">
            Your grades will appear here when you are enrolled in a course.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {selectedCourse.subscriptionActive && historyQuery.data && (
            <StudentGradeSummary
              course={selectedCourse}
              average={historyQuery.data.grades.average}
              rows={gradeRows}
              studentName={profile?.name}
            />
          )}

          {selectedCourse.subscriptionActive && historyQuery.isPending && (
            <div role="status" aria-label="Loading grades">
              <span className="sr-only">Loading grades for {selectedCourse.course.title}</span>
              <div className="h-27 animate-pulse rounded-3xl bg-teal-50 motion-reduce:animate-none" />
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="w-full max-w-105 space-y-2">
              <label
                htmlFor="student-grade-course"
                className="block text-xs font-semibold text-gray-600"
              >
                Course
              </label>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className={`absolute top-1/2 left-3.5 z-10 size-3 -translate-y-1/2 rounded-full ${getCourseAccent(
                    selectedCourse.course.id,
                  )}`}
                />
                <AsyncSelect
                  key={selectedDelivery || 'unselected'}
                  id="student-grade-course"
                  aria-label="Search courses"
                  value={selectedDelivery}
                  initialLabel={selectedCourse.course.title}
                  placeholder="Search your courses"
                  useSearch={searchCourses}
                  className="h-12 rounded-2xl border-gray-200 bg-white pr-10 pl-10 text-sm shadow-sm focus-visible:ring-2 sm:h-13"
                  onChange={(value) => {
                    setSelectedDeliveryId(value);
                  }}
                  onSelectOption={(option) => {
                    setSelectedDeliveryId(option.value);
                  }}
                />
              </div>
              <p className="text-xs text-gray-600">
                {selectedCourse.label} <span aria-hidden="true">·</span>{' '}
                {selectedCourse.academicYear}
              </p>
            </div>
            <p className="text-xs font-medium text-gray-600 sm:pb-1">
              {courses.length} {courses.length === 1 ? 'course' : 'courses'} available
            </p>
          </div>

          {!selectedCourse.subscriptionActive ? (
            <Alert variant="info">
              Course access has expired. Grades are hidden until your school renews the
              subscription. You can select another active course above.
            </Alert>
          ) : historyQuery.isPending ? null : historyQuery.isError ? (
            <CourseAccessError
              error={historyQuery.error}
              onRetry={() => {
                void historyQuery.refetch();
              }}
            />
          ) : (
            <StudentGradeResults
              rows={gradeRows}
              average={historyQuery.data.grades.average}
              outline={historyQuery.data.outline}
              courseTitle={selectedCourse.course.title}
            />
          )}
        </div>
      )}
    </section>
  );
}
