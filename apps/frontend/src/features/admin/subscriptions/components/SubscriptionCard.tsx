import { useState } from 'react';
import { Ban, CalendarPlus, Pencil } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { COURSE_THUMBNAILS } from '@/components/course/course-thumbnails';
import { ActionMenu, type MenuAction } from '@/components/ui/action-menu';
import { ButtonLink } from '@/components/ui/button-link';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { API_ERROR_CODE, hasErrorCode } from '@/lib/api-errors';
import { formatDayMonthYear } from '@/lib/date-helper';
import { PATHS, withParams } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { toastError } from '@/lib/toast-error';
import { useReturnState } from '@/lib/use-return-state';
import { cn } from '@/lib/utils';
import { getDaysLeft, subscriptionThumbnail } from '../model/rules';
import type { Subscription } from '../model/types';
import { useRevokeSubscription } from '../queries';
import { DeliverySlots } from './DeliverySlots';
import { SubscriptionCover } from './SubscriptionCover';
import { TermTimeline } from './TermTimeline';

/** Revoking a term that has not started deletes it, so nobody loses access. */
function getRevokeCopy({
  status,
  courseTitle,
  schoolName,
  activeDeliveries,
  nextTerm,
}: Subscription) {
  if (status === 'UPCOMING') {
    return {
      action: 'Cancel term',
      title: 'Cancel this upcoming term?',
      description: `${courseTitle} for ${schoolName}. It will be deleted. Current access does not change.`,
      confirmLabel: 'Cancel term',
      pendingLabel: 'Cancelling…',
      done: 'Upcoming term cancelled',
    };
  }
  const affected = activeDeliveries
    ? `${plural(activeDeliveries, 'active delivery', 'active deliveries')} ${activeDeliveries === 1 ? 'loses' : 'lose'} access right away.`
    : 'The school loses access to this course right away.';
  const later = nextTerm
    ? ` The term starting ${formatDayMonthYear(nextTerm.startDate)} is not cancelled. Cancel it too if access should not return.`
    : '';
  return {
    action: 'Revoke',
    title: `Revoke ${courseTitle} for ${schoolName}?`,
    description: `${affected} This can't be undone.${later}`,
    confirmLabel: 'Revoke subscription',
    pendingLabel: 'Revoking…',
    done: 'Subscription revoked',
  };
}

interface SubscriptionCardProps {
  subscription: Subscription;
}

export function SubscriptionCard({ subscription }: SubscriptionCardProps) {
  const navigate = useNavigate();
  const returnState = useReturnState();
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const revoke = useRevokeSubscription();
  const { id, courseTitle, schoolName, status, nextTerm } = subscription;
  const thumbnail = subscriptionThumbnail(subscription);
  const expired = status === 'EXPIRED';
  const endsSoon = getDaysLeft(subscription) !== null;
  const revokeCopy = getRevokeCopy(subscription);
  // A button only when access has stopped or soon will. Otherwise Renew is in the menu.
  const needsRenewal = !nextTerm && (endsSoon || expired);
  const barClass = expired ? 'bg-neutral-400' : COURSE_THUMBNAILS[thumbnail].bar;

  const actions: MenuAction[] = [
    {
      label: 'Edit term',
      icon: Pencil,
      onSelect: () => void navigate(PATHS.admin.subscriptionEdit(id), { state: returnState }),
    },
  ];
  if (!nextTerm) {
    actions.push({
      label: 'Renew',
      icon: CalendarPlus,
      onSelect: () => void navigate(PATHS.admin.subscriptionRenew(id), { state: returnState }),
    });
  }
  if (!expired) {
    actions.push({
      label: revokeCopy.action,
      icon: Ban,
      danger: true,
      disabled: revoke.isPending,
      onSelect: () => {
        setRevokeOpen(true);
      },
    });
  }

  const confirmRevoke = async () => {
    setFailure(null);
    try {
      await revoke.mutateAsync(subscription.id);
      setRevokeOpen(false);
      toast.success(revokeCopy.done);
    } catch (error) {
      // The term is already over or gone, so trying again cannot work.
      if (
        hasErrorCode(error, API_ERROR_CODE.SUBSCRIPTION_ALREADY_ENDED) ||
        hasErrorCode(error, API_ERROR_CODE.SUBSCRIPTION_NOT_FOUND)
      ) {
        setRevokeOpen(false);
        toastError(error);
        return;
      }
      // A toast would sit behind the open dialog, so the reason is shown inside it.
      setFailure({ error });
    }
  };

  return (
    <article className="group relative isolate flex h-full flex-col rounded-lg border border-border bg-white transition-colors hover:border-neutral-400 motion-reduce:transition-none">
      <div className="overflow-hidden rounded-t-lg">
        <SubscriptionCover thumbnail={thumbnail} status={status} />
      </div>
      <div className="absolute top-3 right-3 z-10">
        <ActionMenu
          trigger="floating"
          label={`Actions for ${courseTitle}, ${schoolName}`}
          actions={actions}
        />
      </div>

      <div className="flex-1 px-5 pt-4 pb-5">
        <h2 className="text-lg leading-snug font-semibold">
          <Link
            to={PATHS.admin.subscriptionEdit(id)}
            state={returnState}
            className={cn(stretchedLinkClass, 'line-clamp-2 wrap-anywhere')}
          >
            {courseTitle}
          </Link>
        </h2>
        <p className="mt-0.5 truncate text-sm text-neutral-600" title={schoolName}>
          {schoolName}
        </p>
        <TermTimeline term={subscription} barClass={barClass} />
      </div>

      <div className="flex min-h-16 items-center justify-between gap-3 border-t border-border px-5 py-2">
        <DeliveryUsage subscription={subscription} />
        {needsRenewal ? (
          <ButtonLink
            to={PATHS.admin.subscriptionRenew(id)}
            state={returnState}
            variant="secondary"
            size="sm"
            className="relative z-10"
            aria-label={`Renew ${courseTitle} for ${schoolName}`}
          >
            Renew
          </ButtonLink>
        ) : (
          <DeliverySlots
            used={subscription.activeDeliveries ?? 0}
            max={subscription.maxDeliveries}
            barClass={barClass}
          />
        )}
      </div>

      <ConfirmDialog
        open={revokeOpen}
        tone="danger"
        title={revokeCopy.title}
        description={revokeCopy.description}
        confirmLabel={revokeCopy.confirmLabel}
        cancelLabel="Keep term"
        pending={revoke.isPending}
        pendingLabel={revokeCopy.pendingLabel}
        onConfirm={() => {
          void confirmRevoke();
        }}
        onCancel={() => {
          if (revoke.isPending) return;
          setFailure(null);
          setRevokeOpen(false);
        }}
      >
        {failure && <ActionError failure={failure} />}
      </ConfirmDialog>
    </article>
  );
}

/** Only the current term reports usage: the limit of another term doesn't apply to today. */
function DeliveryUsage({
  subscription: { schoolId, courseId, activeDeliveries, maxDeliveries },
}: {
  subscription: Subscription;
}) {
  const allowed = plural(maxDeliveries, 'delivery', 'deliveries');
  if (activeDeliveries === null) {
    return <p className="text-sm text-neutral-700">Up to {allowed}</p>;
  }
  return (
    <div>
      <Link
        to={withParams(PATHS.admin.deliveries, { schoolId, courseId, status: 'ACTIVE' })}
        className="relative z-10 text-sm font-medium text-neutral-900 underline decoration-neutral-300 underline-offset-4 hover:text-primary-dark hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {activeDeliveries} of {allowed}
      </Link>
      {activeDeliveries >= maxDeliveries && (
        <p className="mt-0.5 text-xs font-medium text-warning-ink">Limit reached</p>
      )}
    </div>
  );
}
