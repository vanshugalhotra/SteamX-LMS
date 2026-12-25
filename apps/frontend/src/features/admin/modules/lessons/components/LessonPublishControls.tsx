// Status and audience in the editor header, with Publish and Change audience.
import { useState } from 'react';
import { toast } from 'sonner';
import { CourseStatusBadge } from '@/components/ui/CourseStatusBadge';
import { toastError } from '@/lib/toast-error';
import type { LessonLocation } from '../model/lesson-location';
import { audienceChangeAffectsStudents } from '../model/lesson-release';
import type { Lesson } from '../model/types';
import { useUpdateLesson } from '../queries';
import { LessonAudienceDialog } from './LessonAudienceDialog';
import { LessonStatusDialog } from './LessonStatusDialog';

interface LessonPublishControlsProps {
  lesson: Lesson;
  /** Missing while the course outline loads; the actions need its release counts. */
  location: LessonLocation | undefined;
  saved: boolean;
}

export function LessonPublishControls({ lesson, location, saved }: LessonPublishControlsProps) {
  const updateLesson = useUpdateLesson();
  const [publishing, setPublishing] = useState(false);
  const [confirmingAudience, setConfirmingAudience] = useState(false);
  const nextAudience = lesson.audience === 'STUDENT' ? 'TEACHER_ONLY' : 'STUDENT';

  const changeAudience = async () => {
    setConfirmingAudience(false);
    try {
      await updateLesson.mutateAsync({ id: lesson.id, body: { audience: nextAudience } });
      toast.success(
        nextAudience === 'STUDENT' ? 'Lesson is now for students' : 'Lesson is now teachers only',
      );
    } catch (error) {
      toastError(error);
    }
  };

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
          <button
            type="button"
            className="lx-btn lx-btn-gh le-btn-sm"
            disabled={updateLesson.isPending}
            onClick={() => {
              if (audienceChangeAffectsStudents(location.lesson, nextAudience)) {
                setConfirmingAudience(true);
              } else {
                void changeAudience();
              }
            }}
          >
            {nextAudience === 'STUDENT' ? 'Change to students' : 'Change to teachers only'}
          </button>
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
          {confirmingAudience && (
            <LessonAudienceDialog
              title={lesson.title}
              releaseCount={location.lesson.releaseCount}
              nextAudience={nextAudience}
              onConfirm={() => {
                void changeAudience();
              }}
              onCancel={() => {
                setConfirmingAudience(false);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
