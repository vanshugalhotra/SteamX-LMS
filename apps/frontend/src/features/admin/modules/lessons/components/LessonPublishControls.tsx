// Status, audience and Publish in the editor header. The audience is changed from the course page.
import { useState } from 'react';
import { CourseStatusBadge } from '@/components/ui/CourseStatusBadge';
import type { LessonLocation } from '../model/lesson-location';
import type { Lesson } from '../model/types';
import { LessonStatusDialog } from './LessonStatusDialog';

interface LessonPublishControlsProps {
  lesson: Lesson;
  /** Missing while the course outline loads; the actions need its release counts. */
  location: LessonLocation | undefined;
  saved: boolean;
}

export function LessonPublishControls({ lesson, location, saved }: LessonPublishControlsProps) {
  const [publishing, setPublishing] = useState(false);

  const blocker =
    location?.module.status !== 'ACTIVE'
      ? 'Publish its module first.'
      : saved
        ? ''
        : 'Save your changes before publishing.';

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <CourseStatusBadge status={lesson.status} />
      <span className="le-mt">
        {lesson.audience === 'STUDENT' ? 'For students' : 'Teachers only'}
      </span>
      {location && (
        <>
          {lesson.status !== 'ACTIVE' && (
            <>
              <button
                type="button"
                className="lx-btn lx-btn-gh le-btn-sm"
                disabled={blocker !== ''}
                onClick={() => {
                  setPublishing(true);
                }}
              >
                {lesson.status === 'ARCHIVED' ? 'Publish again' : 'Publish'}
              </button>
              {blocker && <span className="le-mt">{blocker}</span>}
            </>
          )}
          {publishing && (
            <LessonStatusDialog
              lesson={location.lesson}
              nextStatus="ACTIVE"
              onClose={() => {
                setPublishing(false);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
