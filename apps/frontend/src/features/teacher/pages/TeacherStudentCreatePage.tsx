import { useNavigate, useParams } from 'react-router';
import { ErrorState } from '@/components/ui/error-state';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { Alert } from '@/components/ui/alert';
import { useEnrollDeliveryStudents } from '@/features/admin/deliveries/queries';
import { StudentForm } from '@/features/admin/students/components/StudentForm';
import { DeliveryBlockedNotice } from '@/features/deliveries/components/DeliveryBlockedNotice';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import { useDelivery, useInvalidateEnrollableStudents } from '@/features/deliveries/queries';
import { PATHS } from '@/lib/paths';
import { usePageTitle } from '@/lib/use-page-title';

export function TeacherStudentCreatePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const deliveryQuery = useDelivery(id);
  const delivery = deliveryQuery.data;
  usePageTitle('Create student', delivery?.label ?? 'My deliveries');
  const enrollStudents = useEnrollDeliveryStudents();
  const refreshPicker = useInvalidateEnrollableStudents(id);
  const backToRoster = () => {
    void navigate(PATHS.teacher.deliveryStudents(id), { replace: true });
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
  } else if (deliveryQuery.error && !delivery) {
    // A failed refetch keeps the form, which may be showing a one-time password.
    content = (
      <ErrorState error={deliveryQuery.error} onRetry={() => void deliveryQuery.refetch()} />
    );
  } else if (!delivery) {
    content = <Alert>Delivery details could not be loaded.</Alert>;
  } else {
    content = (
      <div className="space-y-4">
        <p className="text-sm text-neutral-600">
          Search for the student under “Add students” first. Duplicate accounts can’t be merged, and
          only your STEAMX admin can delete an unused one.
        </p>
        <StudentForm
          delivery={{
            enrollStudent: (studentId) =>
              enrollStudents.mutateAsync({ deliveryId: id, body: { studentIds: [studentId] } }),
            schoolId: delivery.schoolId,
            canEnroll: !isDeliveryBlocked(delivery),
            onChanged: () => void refreshPicker(),
          }}
          onDone={backToRoster}
          onCancel={backToRoster}
        />
      </div>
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
      bare
      tabs={
        delivery && (
          <DeliveryBlockedNotice
            delivery={delivery}
            note="You can create the account now, but not enroll the student yet."
          />
        )
      }
    >
      {content}
    </FormPageLayout>
  );
}
