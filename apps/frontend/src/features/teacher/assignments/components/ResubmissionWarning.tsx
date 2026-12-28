/** Shown while grading by hand: a resubmission would delete the grades given here. */
import { toast } from 'sonner';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { toastError } from '@/lib/toast-error';
import type { DeliveryAssignmentDetail } from '../model/types';
import { useUpdateDeliveryAssignment } from '../queries';

export function ResubmissionWarning({
  deliveryId,
  assignment,
}: {
  deliveryId: string;
  assignment: DeliveryAssignmentDetail;
}) {
  const update = useUpdateDeliveryAssignment();
  // A quiz is graded automatically again, so no teacher work is lost.
  const isAutoGraded = assignment.items.every(({ type }) => type === 'SINGLE_CHOICE');
  if (!assignment.allowResubmission || isAutoGraded) return null;

  const turnOff = async () => {
    try {
      await update.mutateAsync({
        deliveryId,
        assignmentId: assignment.id,
        payload: { allowResubmission: false },
      });
      toast.success('Resubmission turned off');
    } catch (error) {
      toastError(error);
    }
  };

  return (
    <Alert
      variant="warning"
      title="Students can still resubmit"
      action={
        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={update.isPending}
          onClick={() => void turnOff()}
        >
          Turn off
        </Button>
      }
    >
      A new submission deletes the old work, grade and feedback. Turn this off for the whole class
      before you grade.
    </Alert>
  );
}
