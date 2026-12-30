import { DeleteDialog } from '@/components/ui/delete-dialog';
import type { Course } from '../model/types';
import { useDeleteCourse } from '../queries';

interface CourseDeleteDialogProps {
  course: Pick<Course, 'id' | 'title'>;
  open: boolean;
  onDeleted?: () => void;
  onClose: () => void;
}

export function CourseDeleteDialog({ course, open, onDeleted, onClose }: CourseDeleteDialogProps) {
  const remove = useDeleteCourse();

  return (
    <DeleteDialog
      open={open}
      resource="Course"
      name={course.title}
      description="Only a course with no modules, subscriptions, deliveries or assignment templates can be deleted."
      inUseMessage="This course has modules, subscriptions, deliveries or assignment templates, so it cannot be deleted. Archive it instead."
      onDelete={() => remove.mutateAsync(course.id)}
      onDeleted={onDeleted}
      onClose={onClose}
    />
  );
}
