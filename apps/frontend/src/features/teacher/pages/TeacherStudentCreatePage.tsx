import { useNavigate, useParams } from 'react-router';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useEnrollDeliveryStudents } from '@/features/admin/deliveries/queries';
import { getDeliveryEnrollmentBlockReason } from '@/features/admin/deliveries/model/rules';
import { StudentForm } from '@/features/admin/students/components/StudentForm';
import { useDelivery } from '@/features/deliveries/queries';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useInvalidateEnrollableStudents } from '../enrollments/queries';

export function TeacherStudentCreatePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const deliveryQuery = useDelivery(id);
  const delivery = deliveryQuery.data;
  const enrollStudents = useEnrollDeliveryStudents();
  const refreshPicker = useInvalidateEnrollableStudents();
  const backToRoster = () => {
    void navigate(PATHS.teacher.deliveryStudents(id));
  };

  let content;
  if (!id) {
    content = <Alert>Delivery not found.</Alert>;
  } else if (deliveryQuery.isPending) {
    content = (
      <p role="status" className="p-8 text-center text-sm text-gray-600">
        Loading delivery details…
      </p>
    );
  } else if (deliveryQuery.error) {
    const notFound = deliveryQuery.error instanceof ApiError && deliveryQuery.error.status === 404;
    content = (
      <div className="space-y-3">
        <Alert>{notFound ? 'Delivery not found.' : getErrorMessage(deliveryQuery.error)}</Alert>
        {!notFound && (
          <Button variant="secondary" onClick={() => void deliveryQuery.refetch()}>
            Retry
          </Button>
        )}
      </div>
    );
  } else if (!delivery) {
    content = <Alert>Delivery details could not be loaded.</Alert>;
  } else {
    content = (
      <StudentForm
        delivery={{
          enrollStudent: (studentId) =>
            enrollStudents.mutateAsync({ deliveryId: id, body: { studentIds: [studentId] } }),
          schoolId: delivery.schoolId,
          enrollBlockReason: getDeliveryEnrollmentBlockReason(delivery),
          onChanged: () => void refreshPicker(),
        }}
        onDone={backToRoster}
        onCancel={backToRoster}
      />
    );
  }

  return (
    <FormPageLayout
      title="Create student"
      subtitle={
        delivery
          ? `Create a student account in your school and optionally enroll them in ${delivery.displayName}.`
          : 'Create a student account.'
      }
      backTo={id ? PATHS.teacher.deliveryStudents(id) : PATHS.teacher.deliveries}
      backLabel="Students"
      className="max-w-7xl space-y-3"
      contentClassName="border-0 bg-transparent p-0"
    >
      {content}
    </FormPageLayout>
  );
}
