import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { PATHS, withParams } from '@/lib/paths';
import type { Subscription } from './model/types';

/** After a create or renew: opens every term of that school and offers the next step. */
export function useShowSavedTerm() {
  const navigate = useNavigate();

  return ({ schoolId, courseId, status }: Subscription, message: string) => {
    const createDelivery = {
      label: 'Create delivery',
      onClick: () => {
        void navigate(withParams(PATHS.admin.deliveryNew, { schoolId, courseId }));
      },
    };
    // Deliveries need a current term, so an upcoming one offers nothing to do yet.
    toast.success(message, status === 'ACTIVE' ? { action: createDelivery } : undefined);
    void navigate(withParams(PATHS.admin.subscriptions, { schoolId, status: 'ALL' }), {
      replace: true,
    });
  };
}
