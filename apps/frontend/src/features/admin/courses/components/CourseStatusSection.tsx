import { useState } from 'react';
import { Archive, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cardClass } from '@/components/ui/card-styles';
import { CourseStatusBadge } from '@/components/ui/CourseStatusBadge';
import { cn } from '@/lib/utils';
import type { Course } from '../model/types';
import { courseStatuses } from '../config/courses.config';
import {
  getAllowedCourseStatusTransitions,
  getCourseStatusActionLabel,
  type CourseStatusTransition,
} from '../model/status-transitions';
import { CourseStatusDialog } from './CourseStatusDialog';

const statusIcon = { ACTIVE: Check, ARCHIVED: Archive } as const;

interface CourseStatusSectionProps {
  course: Pick<Course, 'id' | 'title' | 'status'>;
  /** Only the buttons, for the curriculum header. */
  compact?: boolean;
}

export function CourseStatusSection({ course, compact = false }: CourseStatusSectionProps) {
  const [nextStatus, setNextStatus] = useState<CourseStatusTransition | null>(null);

  const actionButtons = getAllowedCourseStatusTransitions(course.status).map((status) => {
    const Icon = statusIcon[status];
    return (
      <Button
        key={status}
        type="button"
        variant="secondary"
        className={
          compact
            ? 'rounded-full border border-white bg-white text-brand-navy hover:border-white hover:bg-gray-100 hover:text-brand-navy'
            : undefined
        }
        onClick={() => {
          setNextStatus(status);
        }}
      >
        <Icon className="size-3.5" aria-hidden="true" />
        {getCourseStatusActionLabel(status, course.status)}
      </Button>
    );
  });

  const dialog = nextStatus && (
    <CourseStatusDialog
      course={course}
      nextStatus={nextStatus}
      onClose={() => {
        setNextStatus(null);
      }}
    />
  );

  if (compact) {
    return (
      <div
        role="group"
        aria-label="Course status actions"
        className="flex flex-wrap items-center gap-2"
      >
        {actionButtons}
        {dialog}
      </div>
    );
  }

  return (
    <section
      aria-labelledby="course-status-title"
      className={cn(cardClass, 'flex flex-wrap items-center justify-between gap-4')}
    >
      <div className="min-w-0 flex-1 basis-64">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="course-status-title" className="font-sans text-sm font-semibold text-neutral-900">
            Course status
          </h2>
          <CourseStatusBadge status={course.status} />
        </div>
        <p className="mt-0.5 text-sm text-neutral-600">
          {courseStatuses[course.status].description}
        </p>
      </div>
      <div className="flex flex-wrap gap-3">{actionButtons}</div>
      {dialog}
    </section>
  );
}
