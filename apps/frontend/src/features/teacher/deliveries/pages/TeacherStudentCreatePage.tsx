import { useNavigate, useParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import {
  useEnrollDeliveryStudents,
  useDelivery,
  useInvalidateEnrollableStudents,
} from '@/features/deliveries/queries';
import { StudentForm } from '@/features/admin/students/components/StudentForm';
import { DeliveryBlockedNotice } from '@/features/deliveries/components/DeliveryBlockedNotice';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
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
  if (deliveryQuery.error && !delivery) {
    // A failed refetch keeps the form, which may be showing a one-time password.
    content = (
      <RecordError
        resource="Delivery"
        error={deliveryQuery.error}
        backTo={PATHS.teacher.deliveries}
        backLabel="Back to deliveries"
        onRetry={() => void deliveryQuery.refetch()}
      />
    );
  } else if (!delivery) {
    content = (
      <p role="status" className="p-8 text-center text-sm text-gray-600">
        Loading delivery details…
      </p>
    );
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
      backTo={PATHS.teacher.deliveryStudents(id)}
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
