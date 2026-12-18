import type { StudentAssignmentGrades, StudentLearningCourse } from '../model/types';
import {
  formatGradePercent,
  getStudentInitials,
  type StudentGradeRow,
} from '../model/grade-history';

export function StudentGradeSummary({
  course,
  average,
  rows,
  studentName,
}: {
  course: StudentLearningCourse;
  average: StudentAssignmentGrades['average'];
  rows: StudentGradeRow[];
  studentName?: string;
}) {
  const studentInitials = getStudentInitials(studentName);
  const ringPercent = Math.min(100, Math.max(0, average?.percent ?? 0));
  const gradedCount = average?.gradedCount ?? rows.filter((row) => row.grade).length;

  return (
    <section className="overflow-hidden rounded-3xl bg-brand-teal p-4 text-brand-navy shadow-sm sm:rounded-[28px] sm:px-7 sm:py-5">
      <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,205px))] xl:items-center">
        <div className="flex min-w-0 items-center gap-3 md:col-span-3 xl:col-span-1 xl:gap-4">
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-base font-semibold text-brand-navy sm:size-14"
          >
            {studentInitials}
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-xl leading-tight font-semibold sm:text-[26px]">
              {course.course.title}
            </h2>
            <p className="mt-1 truncate text-xs font-medium sm:text-sm">
              {studentName && (
                <>
                  {studentName}
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                </>
              )}
              {course.label}
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              {course.academicYear}
            </p>
          </div>
        </div>

        <div className="flex min-h-19 items-center gap-3 rounded-2xl bg-white px-3 py-2.5 shadow-sm">
          <span className="relative grid size-14 shrink-0 place-items-center">
            <svg
              className="absolute inset-0 size-full -rotate-90"
              viewBox="0 0 50 50"
              aria-hidden="true"
            >
              <circle cx="25" cy="25" r="21" fill="none" stroke="#e5e7eb" strokeWidth="5" />
              <circle
                cx="25"
                cy="25"
                r="21"
                fill="none"
                stroke="#ff6955"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={`${(ringPercent * 1.3195).toFixed(1)} 200`}
              />
            </svg>
            <strong className="text-xs">
              {average ? `${String(Math.round(average.percent))}%` : '—'}
            </strong>
          </span>
          <span className="grid min-w-0 gap-0.5">
            <span className="text-xs text-gray-600">Average</span>
            <strong className="truncate text-base leading-tight sm:text-lg">
              {average ? formatGradePercent(average.percent) : 'No grades yet'}
            </strong>
          </span>
        </div>

        <div className="flex min-h-19 items-center gap-3 rounded-2xl bg-white px-3 py-2.5 shadow-sm">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-sun text-xl font-bold">
            {average?.letter ?? '—'}
          </span>
          <span className="grid min-w-0 gap-0.5">
            <span className="text-xs text-gray-600">Letter grade</span>
            <strong className="truncate text-sm sm:text-base">
              {average?.level ?? 'No grade yet'}
            </strong>
          </span>
        </div>

        <div className="flex min-h-19 items-center gap-3 rounded-2xl bg-white px-3 py-2.5 shadow-sm">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-gray-100 text-sm font-semibold">
            {gradedCount}/{rows.length}
          </span>
          <span className="grid min-w-0 gap-0.5">
            <span className="text-xs text-gray-600">Assignments</span>
            <strong className="truncate text-sm sm:text-base">{gradedCount} graded</strong>
          </span>
        </div>
      </div>
    </section>
  );
}
