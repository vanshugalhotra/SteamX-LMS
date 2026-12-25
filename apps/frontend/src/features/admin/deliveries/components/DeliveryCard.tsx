import { useState } from 'react';
import { CirclePause, CirclePlay, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ActionMenu } from '@/components/ui/action-menu';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { ButtonLink } from '@/components/ui/button-link';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { DeliveryCardArtwork } from '@/features/deliveries/components/DeliveryCardArtwork';
import { DeliveryStatusBadges } from '@/features/deliveries/components/DeliveryStatusBadges';
import { PATHS } from '@/lib/paths';
import { DeliveryFormDialog } from './DeliveryFormDialog';
import { useDeleteDelivery, useUpdateDeliveryStatus } from '../queries';
import type { Delivery } from '../model/types';

interface DeliveryCardProps {
  delivery: Delivery;
  schoolName: string;
}

export function DeliveryCard({ delivery, schoolName }: DeliveryCardProps) {
  const updateStatus = useUpdateDeliveryStatus();
  const remove = useDeleteDelivery();
  const [renaming, setRenaming] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [statusError, setStatusError] = useState<ActionFailure | null>(null);
  const nextStatus = delivery.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';

  const changeStatus = async () => {
    setStatusError(null);
    try {
      await updateStatus.mutateAsync({ id: delivery.id, status: nextStatus });
      setConfirmStatus(false);
      toast.success(`Delivery ${nextStatus === 'ACTIVE' ? 'activated' : 'deactivated'}`);
    } catch (error) {
      setConfirmStatus(false);
      setStatusError({ error });
    }
  };

  return (
    <article className="overflow-hidden rounded-3xl bg-white shadow-md transition-shadow hover:shadow-lg">
      <DeliveryCardArtwork delivery={delivery}>
        <div className="absolute right-3 top-3">
          <ActionMenu
            label={`Actions for ${delivery.displayName}`}
            actions={[
              {
                label: 'Rename',
                icon: Pencil,
                onSelect: () => {
                  setRenaming(true);
                },
              },
              {
                label: nextStatus === 'ACTIVE' ? 'Activate' : 'Deactivate',
                icon: nextStatus === 'ACTIVE' ? CirclePlay : CirclePause,
                disabled: updateStatus.isPending,
                onSelect: () => {
                  setStatusError(null);
                  setConfirmStatus(true);
                },
              },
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
        </div>
      </DeliveryCardArtwork>
      <div className="space-y-3 p-4">
        <div className="min-w-0">
          <h2 className="truncate text-[13px] font-semibold">{delivery.course.title}</h2>
          <p className="mt-0.5 truncate text-[11px] text-gray-600">{schoolName}</p>
        </div>
        <DeliveryStatusBadges
          status={delivery.status}
          subscriptionActive={delivery.subscriptionActive}
        />
        <div className="flex gap-2">
          <ButtonLink
            to={PATHS.admin.deliveryTeachers(delivery.id)}
            variant="secondary"
            size="sm"
            className="flex-1"
          >
            Teachers
          </ButtonLink>
          <ButtonLink
            to={PATHS.admin.deliveryStudents(delivery.id)}
            variant="secondary"
            size="sm"
            className="flex-1"
          >
            Students
          </ButtonLink>
        </div>
        {statusError && <ActionError failure={statusError} />}
      </div>
      {renaming && (
        <DeliveryFormDialog
          delivery={delivery}
          onClose={() => {
            setRenaming(false);
          }}
        />
      )}
      <ConfirmDialog
        open={confirmStatus}
        tone={nextStatus === 'ACTIVE' ? 'default' : 'danger'}
        title={`${nextStatus === 'ACTIVE' ? 'Activate' : 'Deactivate'} ${delivery.displayName}?`}
        description={
          nextStatus === 'ACTIVE'
            ? 'Activating requires a published course, a current subscription, and available delivery capacity.'
            : 'Its students lose access until you activate it again. Nothing is deleted.'
        }
        confirmLabel={nextStatus === 'ACTIVE' ? 'Activate delivery' : 'Deactivate delivery'}
        pending={updateStatus.isPending}
        pendingLabel="Updating…"
        onConfirm={() => {
          void changeStatus();
        }}
        onCancel={() => {
          if (!updateStatus.isPending) setConfirmStatus(false);
        }}
      />
      <DeleteDialog
        open={deleting}
        resource="Delivery"
        name={delivery.displayName}
        description="Only a delivery that never had students or assignments can be deleted. Its teacher assignments and lesson releases are deleted too."
        inUseMessage="This delivery has assignments or enrollments, including removed students, so it cannot be deleted. Deactivate it instead."
        onDelete={() => remove.mutateAsync(delivery.id)}
        onClose={() => {
          setDeleting(false);
        }}
      />
    </article>
  );
}
