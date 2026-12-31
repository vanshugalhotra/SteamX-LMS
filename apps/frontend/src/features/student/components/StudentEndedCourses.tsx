import { Lock } from 'lucide-react';
import type { StudentLearningCourse } from '../model/types';

/** A quiet line below the active courses, so a student knows where the work of an ended one went. */
export function StudentEndedCourses({ courses }: { courses: StudentLearningCourse[] }) {
  if (courses.length === 0) return null;
  return (
    <p className="flex items-start gap-2 text-sm text-neutral-600">
      <Lock className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span className="min-w-0 wrap-break-word">
        {courses.map(({ course }) => course.title).join(', ')}: access has ended. Your work is
        saved. Ask your teacher.
      </span>
    </p>
  );
}
