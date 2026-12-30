import { useState } from 'react';
import { Archive, Check, Pencil, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router';
import { ActionMenu } from '@/components/ui/action-menu';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { PATHS } from '@/lib/paths';
import {
  getAllowedCourseStatusTransitions,
  getCourseStatusActionLabel,
  type CourseStatusTransition,
} from '../model/status-transitions';
import type { Course } from '../model/types';
import { useDeleteCourse } from '../queries';
import { CourseStatusDialog } from './CourseStatusDialog';

/** Actions on a course card, with their confirm dialogs. */
export function CourseCardMenu({ course }: { course: Course }) {
  const navigate = useNavigate();
  const [nextStatus, setNextStatus] = useState<CourseStatusTransition | null>(null);
  const remove = useDeleteCourse();
  const [deleting, setDeleting] = useState(false);

  return (
    <>
      <ActionMenu
        label={`Actions for ${course.title}`}
        trigger="floating"
        actions={[
          {
            label: 'Edit course',
            icon: Pencil,
            onSelect: () => {
              void navigate(PATHS.admin.courseEdit(course.id));
            },
          },
          ...getAllowedCourseStatusTransitions(course.status).map((status) => ({
            label: getCourseStatusActionLabel(status, course.status),
            icon: status === 'ACTIVE' ? Check : Archive,
            danger: status === 'ARCHIVED',
            onSelect: () => {
              setNextStatus(status);
            },
          })),
          {
            label: 'Delete',
            icon: Trash2,
            danger: true,
            onSelect: () => {
              setDeleting(true);
            },
          },
        ]}
      />
      {nextStatus && (
        <CourseStatusDialog
          course={course}
          nextStatus={nextStatus}
          onClose={() => {
            setNextStatus(null);
          }}
        />
      )}
      <DeleteDialog
        open={deleting}
        resource="Course"
        name={course.title}
        description="Only a course with no modules, subscriptions, deliveries or assignment templates can be deleted."
        inUseMessage="This course has modules, subscriptions, deliveries or assignment templates, so it cannot be deleted. Archive it instead."
        onDelete={() => remove.mutateAsync(course.id)}
        onClose={() => {
          setDeleting(false);
        }}
      />
    </>
  );
}
