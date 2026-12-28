import { CreditCard, Pencil } from 'lucide-react';
import { API_ERROR_CODE, hasErrorCode } from '@/lib/api-errors';
import { toastError } from '@/lib/toast-error';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { Badge } from '@/components/ui/badge';
import { formatDayMonthYear } from '@/lib/date-helper';
import { PATHS, withParams } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { useReturnState } from '@/lib/use-return-state';
import { cn } from '@/lib/utils';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { SubscriptionStatusBadge } from './SubscriptionStatusBadge';
import { getDaysLeft, isRenewedWithoutGap } from '../model/rules';
import type { Subscription } from '../model/types';
import { useRevokeSubscription } from '../queries';
import { getCourseAccent } from '@/lib/course-accent';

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

/** What the end date means for the school, or null when nothing needs attention. */
function getEndNote(subscription: Subscription, daysLeft: number | null) {
  if (daysLeft !== null) {
    return "After the end date, students lose access and teachers can't grade.";
  }
  if (subscription.status === 'EXPIRED' && !subscription.nextTerm) {
    return 'Renew to restore access. Nothing was deleted.';
  }
  return null;
}

interface SubscriptionCardProps {
  subscription: Subscription;
}

export function SubscriptionCard({ subscription }: SubscriptionCardProps) {
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const revoke = useRevokeSubscription();
  // Only the current term reports usage; other terms' caps don't apply to today's deliveries.
  const { activeDeliveries, maxDeliveries, nextTerm } = subscription;
  const usage =
    activeDeliveries === null ? null : Math.min(100, (activeDeliveries / maxDeliveries) * 100);
  const term = `${formatDayMonthYear(subscription.startDate)} – ${formatDayMonthYear(subscription.endDate)}`;
  const daysLeft = getDaysLeft(subscription);
  const endNote = getEndNote(subscription, daysLeft);
  const revokeCopy = getRevokeCopy(subscription);
  const returnState = useReturnState();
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
    <article className="relative isolate overflow-hidden rounded-3xl bg-white shadow-md transition-shadow hover:shadow-lg">
      <div
        className={cn(
          'relative grid min-h-36 place-items-center overflow-hidden p-4 text-center',
          getCourseAccent(subscription.courseId),
        )}
      >
        <span
          aria-hidden="true"
          className="absolute -left-5 top-8 size-20 rounded-full bg-white/25"
        />
        <span
          aria-hidden="true"
          className="absolute -right-3 -top-4 size-14 rounded-full bg-white/20"
        />
        <div className="relative">
          <CreditCard className="mx-auto size-9" aria-hidden="true" />
          <p className="mt-3 text-xs font-semibold">{term}</p>
        </div>
      </div>
      <div className="space-y-3 p-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">
            <Link
              to={PATHS.admin.subscriptionEdit(subscription.id)}
              state={returnState}
              className={cn(stretchedLinkClass, 'truncate')}
            >
              {subscription.courseTitle}
            </Link>
          </h2>
          <p className="mt-0.5 truncate text-xs text-neutral-600">{subscription.schoolName}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SubscriptionStatusBadge status={subscription.status} />
          {daysLeft !== null && (
            <Badge variant="warning">
              {daysLeft === 0 ? 'Ends today' : `Ends in ${plural(daysLeft, 'day')}`}
            </Badge>
          )}
          {activeDeliveries === null ? (
            <Badge>{`Up to ${plural(maxDeliveries, 'delivery', 'deliveries')}`}</Badge>
          ) : (
            <Link
              to={withParams(PATHS.admin.deliveries, {
                schoolId: subscription.schoolId,
                courseId: subscription.courseId,
                status: 'ACTIVE',
              })}
              className="relative z-10 text-xs font-medium text-primary-dark underline"
            >
              {activeDeliveries} of {plural(maxDeliveries, 'delivery', 'deliveries')}
            </Link>
          )}
          {activeDeliveries !== null && activeDeliveries >= maxDeliveries && (
            <Badge variant="warning">Limit reached</Badge>
          )}
        </div>
        {endNote && <p className="text-xs text-neutral-600">{endNote}</p>}
        {nextTerm && (
          <p className="text-xs text-neutral-600">
            {isRenewedWithoutGap(subscription)
              ? `Renewed until ${formatDayMonthYear(nextTerm.endDate)}`
              : `Next term: ${formatDayMonthYear(nextTerm.startDate)} – ${formatDayMonthYear(nextTerm.endDate)}`}
          </p>
        )}
        {usage !== null && (
          <div
            role="progressbar"
            aria-label="Active deliveries used"
            aria-valuemin={0}
            aria-valuemax={maxDeliveries}
            aria-valuenow={activeDeliveries ?? undefined}
            className="h-1.5 overflow-hidden rounded-full bg-brand-chip"
          >
            <div
              className="h-full rounded-full bg-brand-teal"
              style={{ width: `${String(usage)}%` }}
            />
          </div>
        )}
        <div className="relative z-10 flex flex-wrap gap-2">
          <ButtonLink
            to={PATHS.admin.subscriptionEdit(subscription.id)}
            state={returnState}
            variant="secondary"
            size="sm"
            className="flex-1"
          >
            <Pencil className="size-3.5" aria-hidden="true" />
            Edit
          </ButtonLink>
          {!nextTerm && (
            <ButtonLink
              to={PATHS.admin.subscriptionRenew(subscription.id)}
              state={returnState}
              variant="secondary"
              size="sm"
              className="flex-1"
            >
              Renew
            </ButtonLink>
          )}
          {subscription.status !== 'EXPIRED' && (
            <Button
              type="button"
              variant="dangerOutline"
              size="sm"
              className="flex-1"
              disabled={revoke.isPending}
              onClick={() => {
                setRevokeOpen(true);
              }}
            >
              {revokeCopy.action}
            </Button>
          )}
        </div>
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
