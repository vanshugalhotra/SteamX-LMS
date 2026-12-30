import { useState } from 'react';
import { CirclePause, CirclePlay, Pencil, Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { ActionMenu } from '@/components/ui/action-menu';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { ButtonLink } from '@/components/ui/button-link';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { DeliveryCardArtwork } from '@/features/deliveries/components/DeliveryCardArtwork';
import { DeliveryStatusBadge } from '@/features/deliveries/components/DeliveryStatusBadge';
import { ApiError } from '@/lib/api-client';
import { PATHS, withParams } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { useReturnState } from '@/lib/use-return-state';
import { cn } from '@/lib/utils';
import { ActivateDeliveryDialog } from './ActivateDeliveryDialog';
import { DeliveryFormDialog } from './DeliveryFormDialog';
import { useDeleteDelivery, useUpdateDeliveryStatus } from '../queries';
import type { Delivery, DeliveryStatus } from '../model/types';

/** Says how much the delivery holds, when the API sent the counts. */
function inUseMessage(error: unknown) {
  const details = error instanceof ApiError ? error.details : undefined;
  const { enrollments = 0, assignments = 0 } = (details ?? {}) as {
    enrollments?: number;
    assignments?: number;
  };
  const found = [
    enrollments > 0 && `${plural(enrollments, 'student')} (current or removed)`,
    assignments > 0 && plural(assignments, 'assignment'),
  ].filter(Boolean);
  return `This delivery has ${found.join(' and ') || 'students or assignments'}, so it cannot be deleted. Deactivate it instead.`;
}

function describeDeactivation(studentCount: number) {
  const students =
    studentCount === 0
      ? 'It has no active students. Nothing is deleted.'
      : `${plural(studentCount, 'student')} ${studentCount === 1 ? 'loses' : 'lose'} access until you activate it again. Their work and grades are kept.`;
  return `${students} Teachers can't release lessons, enroll or grade while it is inactive. Activating it again needs a current subscription with room.`;
}

interface DeliveryCardProps {
  delivery: Delivery;
  schoolName: string;
}

export function DeliveryCard({ delivery, schoolName }: DeliveryCardProps) {
  const updateStatus = useUpdateDeliveryStatus();
  const remove = useDeleteDelivery();
  const [renaming, setRenaming] = useState(false);
  /** The status asked for. Kept, because the delivery's own status changes while saving. */
  const [confirmStatus, setConfirmStatus] = useState<DeliveryStatus | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [statusError, setStatusError] = useState<ActionFailure | null>(null);
  const returnState = useReturnState();
  const { activeTeachers, activeStudentCount } = delivery;
  const nextStatus = delivery.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';

  const changeStatus = async (status: DeliveryStatus) => {
    setStatusError(null);
    try {
      await updateStatus.mutateAsync({ id: delivery.id, status });
      setConfirmStatus(null);
      toast.success(`Delivery ${status === 'ACTIVE' ? 'activated' : 'deactivated'}`);
    } catch (error) {
      setConfirmStatus(null);
      setStatusError({ error });
    }
  };

  return (
    <article className="relative isolate overflow-hidden rounded-3xl bg-white shadow-md transition-shadow hover:shadow-lg">
      <DeliveryCardArtwork delivery={delivery}>
        <div className="absolute right-3 top-3 z-10">
          <ActionMenu
            trigger="floating"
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
                  setConfirmStatus(nextStatus);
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
          <h2 className="text-sm font-semibold">
            <Link
              to={PATHS.admin.deliveryStudents(delivery.id)}
              state={returnState}
              className={cn(stretchedLinkClass, 'truncate')}
            >
              {delivery.course.title}
            </Link>
          </h2>
          <p className="mt-0.5 truncate text-xs text-neutral-600">{schoolName}</p>
          <p className="mt-0.5 flex gap-1 text-xs text-neutral-600">
            {activeTeachers.length > 0 ? (
              <span className="truncate">{activeTeachers.map(({ name }) => name).join(', ')}</span>
            ) : (
              <span className="font-medium text-warning-ink">No active teacher</span>
            )}
            <span aria-hidden="true">·</span>
            {activeStudentCount > 0 ? (
              <span className="shrink-0">{plural(activeStudentCount, 'student')}</span>
            ) : (
              <span className="shrink-0 font-medium text-warning-ink">No students</span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <DeliveryStatusBadge
            status={delivery.status}
            subscriptionActive={delivery.subscriptionActive}
          />
          {!delivery.subscriptionActive && (
            <Link
              to={withParams(PATHS.admin.subscriptions, {
                schoolId: delivery.schoolId,
                courseId: delivery.course.id,
                status: 'ALL',
              })}
              className="relative z-10 text-xs font-medium text-primary-dark underline"
            >
              View subscriptions
            </Link>
          )}
        </div>
        <div className="relative z-10 flex gap-2">
          <ButtonLink
            to={PATHS.admin.deliveryTeachers(delivery.id)}
            aria-label={`Teachers of ${delivery.displayName}`}
            state={returnState}
            variant="secondary"
            size="sm"
            className="flex-1"
          >
            Teachers
          </ButtonLink>
          <ButtonLink
            to={PATHS.admin.deliveryStudents(delivery.id)}
            aria-label={`Students of ${delivery.displayName}`}
            state={returnState}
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
      {confirmStatus === 'ACTIVE' && (
        <ActivateDeliveryDialog
          delivery={delivery}
          pending={updateStatus.isPending}
          onConfirm={() => {
            void changeStatus('ACTIVE');
          }}
          onClose={() => {
            setConfirmStatus(null);
          }}
        />
      )}
      <ConfirmDialog
        open={confirmStatus === 'INACTIVE'}
        tone="danger"
        title={`Deactivate ${delivery.displayName}?`}
        description={describeDeactivation(activeStudentCount)}
        confirmLabel="Deactivate delivery"
        pending={updateStatus.isPending}
        pendingLabel="Deactivating…"
        onConfirm={() => {
          void changeStatus('INACTIVE');
        }}
        onCancel={() => {
          if (!updateStatus.isPending) setConfirmStatus(null);
        }}
      />
      <DeleteDialog
        open={deleting}
        resource="Delivery"
        name={delivery.displayName}
        description="Only a delivery that never had students or assignments can be deleted. Its teacher assignments and lesson releases are deleted too."
        inUseMessage={inUseMessage}
        onDelete={() => remove.mutateAsync(delivery.id)}
        onClose={() => {
          setDeleting(false);
        }}
      />
    </article>
  );
}
