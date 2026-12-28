import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { deliveryReadKeys } from '@/features/deliveries/queries';
import { refreshAfterRefusal } from '@/lib/refresh-after-refusal';
import {
  createSubscription,
  fetchSubscription,
  fetchSubscriptions,
  renewSubscription,
  revokeSubscription,
  updateSubscription,
} from './api/api';
import type {
  CreateSubscriptionPayload,
  RenewSubscriptionPayload,
  SubscriptionListParams,
  UpdateSubscriptionPayload,
} from './model/types';

export const subscriptionKeys = {
  all: ['subscriptions'] as const,
  list: (params: SubscriptionListParams) => [...subscriptionKeys.all, 'list', params] as const,
  detail: (id: string) => [...subscriptionKeys.all, 'detail', id] as const,
};

export function subscriptionsQueryOptions(params: SubscriptionListParams) {
  return queryOptions({
    queryKey: subscriptionKeys.list(params),
    queryFn: () => fetchSubscriptions(params),
    placeholderData: keepPreviousData,
  });
}

export function useSubscriptions(
  params: SubscriptionListParams,
  options: { enabled?: boolean; refetchOnWindowFocus?: 'always' } = {},
) {
  return useQuery({ ...subscriptionsQueryOptions(params), ...options });
}

export function useSubscription(id: string) {
  return useQuery({
    queryKey: subscriptionKeys.detail(id),
    queryFn: () => fetchSubscription(id),
    enabled: id !== '',
  });
}

/** Deliveries show whether their school has a current subscription, so they refresh too. */
function useInvalidateSubscriptions() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: subscriptionKeys.all }),
      queryClient.invalidateQueries({ queryKey: deliveryReadKeys.all }),
    ]);
}

export function useCreateSubscription() {
  const invalidate = useInvalidateSubscriptions();
  return useMutation({
    mutationFn: (payload: CreateSubscriptionPayload) => createSubscription(payload),
    onSuccess: invalidate,
    onError: refreshAfterRefusal(invalidate),
  });
}

export function useUpdateSubscription() {
  const invalidate = useInvalidateSubscriptions();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateSubscriptionPayload }) =>
      updateSubscription(id, body),
    onSuccess: invalidate,
    onError: refreshAfterRefusal(invalidate),
  });
}

export function useRenewSubscription() {
  const invalidate = useInvalidateSubscriptions();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: RenewSubscriptionPayload }) =>
      renewSubscription(id, body),
    onSuccess: invalidate,
    onError: refreshAfterRefusal(invalidate),
  });
}

export function useRevokeSubscription() {
  const invalidate = useInvalidateSubscriptions();
  return useMutation({
    mutationFn: revokeSubscription,
    // Also after a refusal: the card is then out of date.
    onSettled: invalidate,
  });
}
