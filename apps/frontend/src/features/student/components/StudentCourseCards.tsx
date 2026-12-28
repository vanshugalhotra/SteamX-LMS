/** The student's courses as cards, shared by the dashboard and the Courses page. */
import { useId } from 'react';
import { BookOpen } from 'lucide-react';
import type { StudentDashboardCourse } from '../model/dashboard-types';
import type { StudentLearningCourse } from '../model/types';
import { StudentCourseCard } from './StudentCourseCard';
import { courseGridClass } from './student-styles';

const OPEN_STATES = ['IN_PROGRESS', 'NOTHING_RELEASED', 'UP_TO_DATE'] as const;

/** Ended courses sit under their own heading, so their titles are one level lower. */
const HEADINGS = { 2: { own: 'h2', nested: 'h3' }, 3: { own: 'h3', nested: 'h4' } } as const;

/** `details` adds the description, year and ended-course progress. Cards also work without it. */
export function StudentCourseCards({
  courses,
  details,
  headingLevel,
}: {
  courses: StudentDashboardCourse[];
  details?: StudentLearningCourse[];
  /** One below the heading this sits under: 2 below the page title, 3 inside a section. */
  headingLevel: keyof typeof HEADINGS;
}) {
  const { own: Heading, nested } = HEADINGS[headingLevel];
  const endedHeadingId = useId();
  const detailsByDelivery = new Map(details?.map((item) => [item.deliveryId, item]));
  const open = OPEN_STATES.flatMap((state) => courses.filter((course) => course.state === state));
  const ended = courses.filter((course) => course.state === 'ACCESS_ENDED');

  if (courses.length === 0) {
    return (
      <div className="grid justify-items-center gap-3 rounded-lg border border-dashed border-neutral-300 bg-white px-6 py-12 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-yellow-100 text-neutral-900">
          <BookOpen className="size-7" aria-hidden="true" />
        </span>
        <Heading className="text-lg font-semibold">You&apos;re not in any course yet</Heading>
        <p className="text-sm text-neutral-600">Ask your teacher to add you.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {open.length > 0 ? (
        <div className={courseGridClass}>
          {open.map((course, index) => (
            <StudentCourseCard
              key={course.deliveryId}
              course={course}
              details={detailsByDelivery.get(course.deliveryId)}
              heading={Heading}
              isNext={index === 0 && course.state === 'IN_PROGRESS'}
            />
          ))}
        </div>
      ) : (
        <p className="text-sm text-neutral-600">No open courses right now. Ask your teacher.</p>
      )}
      {ended.length > 0 && (
        <section aria-labelledby={endedHeadingId} className="space-y-3">
          <Heading id={endedHeadingId} className="text-base font-semibold">
            Access ended
          </Heading>
          <div className={courseGridClass}>
            {ended.map((course) => (
              <StudentCourseCard
                key={course.deliveryId}
                course={course}
                details={detailsByDelivery.get(course.deliveryId)}
                heading={nested}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
