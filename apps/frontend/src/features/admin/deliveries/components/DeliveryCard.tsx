import { useState, type ReactNode } from 'react';
import { CirclePause, CirclePlay, Pencil, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { courseThumbnailKey } from '@/components/course/course-thumbnails';
import { ActionMenu } from '@/components/ui/action-menu';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import { ApiError } from '@/lib/api-client';
import { PATHS, withParams } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { useReturnState } from '@/lib/use-return-state';
import { cn } from '@/lib/utils';
import { ActivateDeliveryDialog } from './ActivateDeliveryDialog';
import { DeliveryCover } from '@/features/deliveries/components/DeliveryCover';
import { RenameDeliveryDialog } from './RenameDeliveryDialog';
import { useDeleteDelivery, useUpdateDeliveryStatus } from '../queries';
import type { Delivery, DeliveryStatus } from '@/features/deliveries/model/types';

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
  /** Undefined while the school names load. */
  schoolName: string | undefined;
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
  const { course, activeTeachers, activeStudentCount } = delivery;
  const inactive = delivery.status === 'INACTIVE';
  const missingSubscription = !inactive && !delivery.subscriptionActive;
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
    <article className="group relative isolate flex h-full flex-col rounded-lg border border-border bg-white transition-colors hover:border-neutral-400 motion-reduce:transition-none">
      <div className="overflow-hidden rounded-t-lg">
        <DeliveryCover
          thumbnail={courseThumbnailKey(course)}
          status={inactive ? 'Inactive' : missingSubscription ? 'Blocked' : 'Active'}
        />
      </div>
      <div className="absolute top-3 right-3 z-10">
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

      <div className="flex-1 px-5 pt-4 pb-5">
        {/* The class is the heading: one course often runs for several classes. */}
        <h2 className="text-xl leading-snug font-semibold">
          <Link
            to={PATHS.admin.deliveryStudents(delivery.id)}
            state={returnState}
            className={cn(stretchedLinkClass, 'line-clamp-2 wrap-anywhere')}
          >
            {delivery.label}
          </Link>
        </h2>
        <p className="mt-0.5 line-clamp-2 text-sm font-medium wrap-anywhere text-neutral-800">
          {course.title}
        </p>
        <p className="mt-0.5 flex gap-1 text-sm text-neutral-600">
          {schoolName && (
            <>
              <span className="truncate" title={schoolName}>
                {schoolName}
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span className="shrink-0">{delivery.academicYear}</span>
        </p>
        {missingSubscription && (
          <p className="mt-3 text-sm text-warning-ink">
            No current subscription.{' '}
            <Link
              to={withParams(PATHS.admin.subscriptions, {
                schoolId: delivery.schoolId,
                courseId: course.id,
                status: 'ALL',
              })}
              className="relative z-10 font-medium underline underline-offset-2"
            >
              View subscriptions
            </Link>
          </p>
        )}
        {statusError && (
          <div className="relative z-10 mt-4">
            <ActionError failure={statusError} />
          </div>
        )}
      </div>

      <div className="flex min-h-14 justify-between border-t border-border">
        <PeopleLink
          to={PATHS.admin.deliveryTeachers(delivery.id)}
          deliveryName={delivery.displayName}
          noun="teacher"
          canAdd={activeTeachers.length === 0 && !inactive}
          className="rounded-bl-lg pr-3 pl-5"
        >
          <TeacherSummary teachers={activeTeachers} />
        </PeopleLink>
        <PeopleLink
          to={PATHS.admin.deliveryStudents(delivery.id)}
          deliveryName={delivery.displayName}
          noun="student"
          canAdd={activeStudentCount === 0 && !isDeliveryBlocked(delivery)}
          className="shrink-0 rounded-br-lg pr-5 pl-3"
        >
          {plural(activeStudentCount, 'student')}
        </PeopleLink>
      </div>

      {renaming && (
        <RenameDeliveryDialog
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

const MAX_AVATARS = 2;

function TeacherSummary({ teachers }: { teachers: Delivery['activeTeachers'] }) {
  if (teachers.length === 0) return 'No active teacher';

  return (
    <>
      <span className="flex shrink-0 -space-x-2">
        {teachers.slice(0, MAX_AVATARS).map(({ id, name }) => (
          <AvatarInitial
            key={id}
            name={name}
            colorId={id}
            size="sm"
            className="ring-2 ring-white"
          />
        ))}
      </span>
      <span className="truncate" title={teachers.map(({ name }) => name).join(', ')}>
        {teachers.length === 1 ? teachers[0].name : plural(teachers.length, 'teacher')}
      </span>
    </>
  );
}

/** One end of the card's bottom row: who is in the delivery, or a prompt to add the first ones. */
function PeopleLink({
  to,
  deliveryName,
  noun,
  canAdd,
  className,
  children,
}: {
  to: string;
  deliveryName: string;
  noun: 'teacher' | 'student';
  /** There are none yet, and the API would accept some now. */
  canAdd: boolean;
  className: string;
  children: ReactNode;
}) {
  const returnState = useReturnState();

  return (
    <Link
      to={to}
      state={returnState}
      className={cn(
        'relative z-10 flex min-w-0 items-center gap-2 text-sm font-medium transition-colors hover:text-primary-dark hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none',
        canAdd ? 'text-primary' : 'text-neutral-800',
        className,
      )}
    >
      {canAdd ? (
        <>
          <Plus className="-mr-1 size-4" strokeWidth={1.75} aria-hidden="true" />
          Add {noun}s<span className="sr-only"> to {deliveryName}</span>
        </>
      ) : (
        <>
          {children}
          <span className="sr-only">
            , {noun}s of {deliveryName}
          </span>
        </>
      )}
    </Link>
  );
}
