/** Read-only: how one student is doing in a delivery, lesson by lesson and assignment by assignment. */
import { useLocation, useParams } from 'react-router';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { RecordError } from '@/components/ui/record-error';
import { Skeleton } from '@/components/ui/skeleton';
import { getReturnPath } from '@/features/auth/model/redirects';
import { useDelivery, useStudentProgress } from '@/features/deliveries/queries';
import { isTeacherDashboard } from '@/features/teacher/dashboard/return-path';
import { StudentAssignments } from '@/features/teacher/students/components/StudentAssignments';
import { StudentHeader } from '@/features/teacher/students/components/StudentHeader';
import { StudentLessons } from '@/features/teacher/students/components/StudentLessons';
import { getLoadError } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { usePageTitle } from '@/lib/use-page-title';

/** Assignments need the width; lessons sit beside them where there is room. */
const columnsClass = 'grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]';

export function TeacherDeliveryStudentPage() {
  const { id = '', studentId = '' } = useParams();
  const progress = useStudentProgress(id, studentId);
  const delivery = useDelivery(id).data;
  const student = progress.data;
  usePageTitle(student?.name ?? 'Student', delivery?.label ?? 'My deliveries');
  const error = getLoadError(progress);
  const backTo = getReturnPath(useLocation().state) ?? PATHS.teacher.deliveryStudents(id);
  const fromDashboard = isTeacherDashboard(backTo);
  const colors = delivery && COURSE_THUMBNAILS[courseThumbnailKey(delivery.course)];

  let content;
  if (error) {
    content = (
      <RecordError
        resource="Student"
        error={error}
        backTo={backTo}
        backLabel={fromDashboard ? 'Back to dashboard' : 'Back to students'}
        onRetry={() => void progress.refetch()}
      />
    );
  } else if (!student) {
    content = (
      <div role="status" aria-label="Loading student" className="space-y-6">
        <Skeleton className="h-52" />
        <div className={columnsClass}>
          <Skeleton className="h-80" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  } else {
    content = (
      <>
        <StudentHeader delivery={delivery} student={student} colors={colors} />
        <div className={columnsClass}>
          <StudentAssignments deliveryId={id} assignments={student.assignments} />
          <StudentLessons lessons={student.lessons} barClass={colors?.bar ?? 'bg-secondary'} />
        </div>
      </>
    );
  }

  return (
    <div className="max-w-7xl space-y-6">
      <Breadcrumb
        items={[
          { label: fromDashboard ? 'Dashboard' : 'Students', to: backTo },
          { label: student?.name ?? 'Student' },
        ]}
      />
      {content}
    </div>
  );
}
