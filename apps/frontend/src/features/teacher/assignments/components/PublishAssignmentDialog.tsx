/** Confirms publishing. Asks for the due date first when there is none, because the API needs one. */
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import type { Delivery } from '@/features/deliveries/model/types';
import { formatDateTime } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { toastError } from '@/lib/toast-error';
import { ASSIGNMENT_ERRORS } from '../config';
import { fromDateTimeLocal } from '@/lib/due-date';
import type { DeliveryAssignmentSummary } from '../model/types';
import { usePublishDeliveryAssignment, useUpdateDeliveryAssignment } from '../queries';
import { PastDueWarning } from './PastDueWarning';

function describeAudience(delivery: Delivery, assignment: DeliveryAssignmentSummary) {
  if (!assignment.anchorReleased) {
    return assignment.lessonId
      ? "Students won't see this until its lesson is released."
      : "Students won't see this until a lesson in its module is released.";
  }
  return delivery.activeStudentCount === 0
    ? 'No students are enrolled yet.'
    : `${plural(delivery.activeStudentCount, 'student')} will see this now.`;
}

interface PublishAssignmentDialogProps {
  delivery: Delivery;
  assignment: DeliveryAssignmentSummary;
  /** The list that Edit should lead back to. */
  from: string;
  onClose: () => void;
}

export function PublishAssignmentDialog({
  delivery,
  assignment,
  from,
  onClose,
}: PublishAssignmentDialogProps) {
  const navigate = useNavigate();
  const update = useUpdateDeliveryAssignment();
  const publish = usePublishDeliveryAssignment();
  const [askDueDate] = useState(assignment.dueAt === null);
  const [dueAt, setDueAt] = useState('');
  const [pending, setPending] = useState(false);

  if (assignment.itemCount === 0) {
    return (
      <ConfirmDialog
        open
        title={`${assignment.title} has no questions`}
        description="Add at least one question before you publish."
        confirmLabel="Add questions"
        onConfirm={() => {
          void navigate(PATHS.teacher.deliveryAssignmentEdit(delivery.id, assignment.id), {
            state: { from },
          });
        }}
        onCancel={onClose}
      />
    );
  }

  const confirm = async () => {
    const ids = { deliveryId: delivery.id, assignmentId: assignment.id };
    setPending(true);
    try {
      if (askDueDate) {
        await update.mutateAsync({ ...ids, payload: { dueAt: fromDateTimeLocal(dueAt) } });
      }
      await publish.mutateAsync(ids);
      toast.success(`${assignment.title} published`);
    } catch (error) {
      toastError(error, ASSIGNMENT_ERRORS, { context: `${assignment.title} was not published.` });
    }
    onClose();
  };

  return (
    <ConfirmDialog
      open
      title={`Publish ${assignment.title}?`}
      description={[
        describeAudience(delivery, assignment),
        ...(!askDueDate && assignment.dueAt ? [`Due ${formatDateTime(assignment.dueAt)}.`] : []),
      ].join(' ')}
      confirmLabel="Publish"
      confirmDisabled={askDueDate && !dueAt}
      pending={pending}
      pendingLabel="Publishing…"
      onConfirm={() => void confirm()}
      onCancel={onClose}
    >
      {askDueDate && (
        <FormField label="Due date" required>
          {(aria) => (
            <Input
              {...aria}
              type="datetime-local"
              value={dueAt}
              disabled={pending}
              onChange={(event) => {
                setDueAt(event.target.value);
              }}
            />
          )}
        </FormField>
      )}
      {assignment.allowResubmission && (
        <p className="mb-3 text-sm text-neutral-600">
          Resubmission is on. A new submission deletes the old work and its grade.
        </p>
      )}
      <PastDueWarning dueAt={askDueDate ? dueAt : (assignment.dueAt ?? '')} />
    </ConfirmDialog>
  );
}
