import { useState } from 'react';
import { Pagination } from '@/components/ui/pagination';
import { useStudentCourses } from '../queries';
import { InactiveCourseNotice } from '../components/InactiveCourseNotice';
import { StudentCourseList } from '../components/StudentCourseList';

export function StudentCoursesPage() {
  const [page, setPage] = useState(1);
  const coursesQuery = useStudentCourses(page);
  const courses = coursesQuery.data;
  const hasInactiveCourses = courses?.items.some((course) => !course.subscriptionActive) ?? false;

  return (
    <section className="space-y-5" aria-labelledby="student-courses-title">
      <header>
        <h1 id="student-courses-title" tabIndex={-1} className="text-[22px] font-semibold">
          Courses
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Browse your enrolled courses and track progress.
        </p>
      </header>
      {hasInactiveCourses && <InactiveCourseNotice />}
      <StudentCourseList
        courses={courses?.items}
        isPending={coursesQuery.isPending}
        isError={coursesQuery.isError}
        onRetry={() => void coursesQuery.refetch()}
        loadingLabel="Loading your courses"
      />
      {courses && courses.total > 0 && (
        <nav aria-label="Course pagination">
          <Pagination
            page={courses.page}
            limit={courses.limit}
            total={courses.total}
            onPageChange={setPage}
          />
        </nav>
      )}
    </section>
  );
}
