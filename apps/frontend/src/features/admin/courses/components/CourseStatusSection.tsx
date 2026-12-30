import { useState } from 'react';
import { Archive, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CourseStatusBadge } from '@/components/ui/CourseStatusBadge';
import { cn } from '@/lib/utils';
import type { Course } from '../model/types';
import { COURSE_STATUSES, courseStatuses } from '../config/courses.config';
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
        className={cn(
          compact
            ? 'rounded-full border border-white bg-white text-brand-navy hover:border-white hover:bg-gray-100 hover:text-brand-navy'
            : 'w-full justify-center',
        )}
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
    <aside
      aria-labelledby="course-status-title"
      className="space-y-4 rounded-3xl bg-white p-5 shadow-md ring-1 ring-gray-200"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="course-status-title" className="text-sm font-semibold">
          Status
        </h2>
        <CourseStatusBadge status={course.status} />
      </div>
      <ul className="space-y-3">
        {COURSE_STATUSES.map((status) => (
          <li key={status} className="flex items-start gap-2.5 text-xs text-gray-600">
            <CourseStatusBadge status={status} />
            <span className="pt-0.5">{courseStatuses[status].description}</span>
          </li>
        ))}
      </ul>
      <div className="space-y-2 border-t border-gray-200 pt-4">
        <h3 className="text-xs font-semibold">Change status</h3>
        {actionButtons}
      </div>
      {dialog}
    </aside>
  );
}
