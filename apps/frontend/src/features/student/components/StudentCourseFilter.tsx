/** Picks a course on the Assignments and Grades pages. */
import { CourseCover } from '@/components/course/CourseCover';
import { courseThumbnailKey } from '@/components/course/course-thumbnails';
import { cn } from '@/lib/utils';
import type { StudentLearningCourse } from '../model/types';

const chipClass = (selected: boolean) =>
  cn(
    'flex h-11 shrink-0 items-center gap-2 rounded-full border pr-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none',
    selected
      ? 'border-primary bg-primary-tint text-primary-dark'
      : 'border-border bg-white text-neutral-800 hover:bg-neutral-100',
  );

export function StudentCourseFilter({
  courses,
  selectedId,
  withAll = false,
  onSelect,
}: {
  courses: StudentLearningCourse[];
  /** Empty for all courses. */
  selectedId: string | undefined;
  /** Adds "All courses" as the first choice. */
  withAll?: boolean;
  onSelect: (deliveryId: string) => void;
}) {
  // A student can take the same course in two classes; then only the class tells them apart.
  const isRepeated = (title: string) =>
    courses.filter(({ course }) => course.title === title).length > 1;

  return (
    // Its own box, so the negative margin below does not eat the page's spacing.
    <div>
      <div
        role="group"
        aria-label="Course"
        // One line that scrolls on a phone. The padding leaves room for the focus ring.
        className="-m-1 flex gap-2 p-1 max-sm:overflow-x-auto sm:flex-wrap"
      >
        {withAll && (
          <button
            type="button"
            aria-pressed={!selectedId}
            onClick={() => {
              onSelect('');
            }}
            className={cn(chipClass(!selectedId), 'pl-4')}
          >
            All courses
          </button>
        )}
        {courses.map(({ deliveryId, course, label }) => (
          <button
            key={deliveryId}
            type="button"
            aria-pressed={deliveryId === selectedId}
            // The full name with the class, for a name that is cut off.
            title={`${course.title} · ${label}`}
            onClick={() => {
              onSelect(deliveryId);
            }}
            className={cn(chipClass(deliveryId === selectedId), 'pl-1.5')}
          >
            <CourseCover
              thumbnail={courseThumbnailKey(course)}
              className="size-8 shrink-0 rounded-full"
            />
            <span className="max-w-48 truncate">{course.title}</span>
            {isRepeated(course.title) && (
              <span className="max-w-32 truncate font-normal">{label}</span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
