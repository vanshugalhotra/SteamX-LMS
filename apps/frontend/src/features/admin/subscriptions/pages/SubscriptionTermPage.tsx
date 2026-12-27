import { useLocation, useNavigate, useParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { getReturnPath } from '@/features/auth/model/redirects';
import { isNotFoundError } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { SubscriptionForm } from '../components/SubscriptionForm';
import { SubscriptionFormLayout } from '../components/SubscriptionFormLayout';
import { useSubscription } from '../queries';
import { useShowSavedTerm } from '../use-show-saved-term';

const PAGE_COPY = {
  edit: {
    title: 'Edit subscription',
    subtitle: 'Update the subscription end date or delivery limit.',
  },
  renew: {
    title: 'Renew subscription',
    subtitle: 'Add a new term for this school and course.',
  },
} as const;

export function SubscriptionTermPage({ mode }: { mode: 'edit' | 'renew' }) {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: subscription, isPending, error, refetch } = useSubscription(id);
  const backTo = getReturnPath(useLocation().state) ?? PATHS.admin.subscriptions;
  const showSavedTerm = useShowSavedTerm();
  const pageCopy = PAGE_COPY[mode];

  let content;
  if (isPending) {
    content = (
      <div
        className="h-48 animate-pulse rounded-xl bg-gray-100"
        role="status"
        aria-label="Loading subscription"
      />
    );
  } else if (!subscription || isNotFoundError(error)) {
    // A failed background refetch keeps the form, so typed changes are not lost.
    content = (
      <RecordError
        resource="Subscription"
        error={error}
        backTo={backTo}
        backLabel="Back to subscriptions"
        onRetry={() => void refetch()}
      />
    );
  } else {
    content = (
      <SubscriptionForm
        key={subscription.id}
        mode={mode}
        subscription={subscription}
        onDone={(saved) => {
          showSavedTerm(saved, 'Subscription renewed');
        }}
        onCancel={() => {
          void navigate(backTo, { replace: true });
        }}
      />
    );
  }

  return (
    <SubscriptionFormLayout title={pageCopy.title} subtitle={pageCopy.subtitle} backTo={backTo}>
      {content}
    </SubscriptionFormLayout>
  );
}
