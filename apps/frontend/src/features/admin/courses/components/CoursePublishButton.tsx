import { useState } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Course } from '../model/types';
import {
  getAllowedCourseStatusTransitions,
  getCourseStatusActionLabel,
} from '../model/status-transitions';
import { CourseStatusDialog } from './CourseStatusDialog';

/** For the course banner. Nothing is shown when the course is already published. */
export function CoursePublishButton({
  course,
}: {
  course: Pick<Course, 'id' | 'title' | 'status'>;
}) {
  const [confirming, setConfirming] = useState(false);
  if (!getAllowedCourseStatusTransitions(course.status).includes('ACTIVE')) return null;

  return (
    <>
      <Button
        type="button"
        variant="brand"
        className="rounded-full"
        onClick={() => {
          setConfirming(true);
        }}
      >
        <Check aria-hidden="true" />
        {getCourseStatusActionLabel('ACTIVE', course.status)}
      </Button>
      {confirming && (
        <CourseStatusDialog
          course={course}
          nextStatus="ACTIVE"
          onClose={() => {
            setConfirming(false);
          }}
        />
      )}
    </>
  );
}
