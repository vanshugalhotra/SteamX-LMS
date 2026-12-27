import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { PATHS } from '@/lib/paths';
import { toastError } from '@/lib/toast-error';
import { ASSIGNMENT_ERRORS } from './config';
import type { DeliveryAssignmentDetail } from './model/types';
import { usePublishDeliveryAssignment } from './queries';

/**
 * Last step of Create and Use template: publishes if asked, then opens the new assignment. It opens
 * even when publishing failed, because trying again from the form would create a second one.
 */
export function useFinishCreate(deliveryId: string, from: string) {
  const navigate = useNavigate();
  const publish = usePublishDeliveryAssignment();

  return async ({ id, title }: Pick<DeliveryAssignmentDetail, 'id' | 'title'>, open: boolean) => {
    if (open) {
      try {
        await publish.mutateAsync({ deliveryId, assignmentId: id });
        toast.success(`${title} published`);
      } catch (error) {
        toastError(error, ASSIGNMENT_ERRORS, { context: 'Saved as draft, but not published.' });
      }
    } else {
      toast.success(`${title} saved as draft`);
    }
    void navigate(PATHS.teacher.deliveryAssignment(deliveryId, id), {
      replace: true,
      state: { from, discardChanges: true },
    });
  };
}
