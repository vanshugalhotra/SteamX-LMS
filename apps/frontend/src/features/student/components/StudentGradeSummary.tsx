import { formatStudentGrade } from '../model/assignment-status';
import type { StudentLearningCourse } from '../model/types';
import type { StudentGradeHistory } from '../queries';

export function StudentGradeSummary({
  course,
  history: { assignments, grades },
}: {
  course: StudentLearningCourse;
  history: StudentGradeHistory;
}) {
  const gradedCount = assignments.filter(({ grade }) => grade).length;
  return (
    <section
      aria-labelledby="student-grade-summary"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-3xl bg-brand-teal p-5 text-brand-navy"
    >
      <div className="min-w-0">
        <h2 id="student-grade-summary" className="wrap-break-word text-xl font-semibold">
          {course.course.title}
        </h2>
        <p className="mt-1 text-sm font-medium">
          {course.label} · {course.academicYear}
        </p>
      </div>
      <div className="rounded-2xl bg-white px-4 py-3">
        <p className="text-xs text-gray-600">Average</p>
        <p className="text-lg font-bold">
          {grades.average ? formatStudentGrade(grades.average) : 'No grades yet'}
        </p>
        <p className="text-xs text-gray-600">
          {gradedCount} of {assignments.length} graded
        </p>
      </div>
    </section>
  );
}
