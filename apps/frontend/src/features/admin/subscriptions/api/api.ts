import { apiFetch } from '@/lib/api-client';
import type { Paginated } from '@/lib/pagination';
import { buildListSearchParams } from '@/lib/search-params';
import type {
  CreateSubscriptionPayload,
  RenewSubscriptionPayload,
  Subscription,
  SubscriptionListParams,
  UpdateSubscriptionPayload,
} from '../model/types';
import { SUBSCRIPTION_ENDPOINTS } from './endpoints';

export function buildSubscriptionListSearchParams(params: SubscriptionListParams) {
  return buildListSearchParams(params.page, params.limit, {
    q: params.q,
    schoolId: params.schoolId,
    courseId: params.courseId,
    status: params.status,
    sort: params.sort,
  });
}

/** GET /subscriptions */
export function fetchSubscriptions(params: SubscriptionListParams) {
  const search = buildSubscriptionListSearchParams(params);
  return apiFetch<Paginated<Subscription>>(`${SUBSCRIPTION_ENDPOINTS.list}?${search.toString()}`);
}

/** The largest page the API returns. */
const MAX_PAGE_SIZE = 100;

/** The saved term that shares days with these dates, to name it in the overlap error. */
export async function findOverlappingTerm({
  schoolId,
  courseId,
  startDate,
  endDate,
  exceptId,
}: {
  schoolId: string;
  courseId: string;
  startDate: string;
  endDate: string;
  /** The term being edited. */
  exceptId?: string;
}) {
  const { items } = await fetchSubscriptions({ page: 1, limit: MAX_PAGE_SIZE, schoolId, courseId });
  return items.find(
    (term) => term.id !== exceptId && term.startDate <= endDate && term.endDate >= startDate,
  );
}

/** GET /subscriptions/:id */
export function fetchSubscription(id: string) {
  return apiFetch<Subscription>(SUBSCRIPTION_ENDPOINTS.byId(id));
}

/** POST /subscriptions */
export function createSubscription(payload: CreateSubscriptionPayload) {
  return apiFetch<Subscription>(SUBSCRIPTION_ENDPOINTS.list, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** PATCH /subscriptions/:id */
export function updateSubscription(id: string, payload: UpdateSubscriptionPayload) {
  return apiFetch<Subscription>(SUBSCRIPTION_ENDPOINTS.byId(id), {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

/** POST /subscriptions/:id/revoke */
export function revokeSubscription(id: string) {
  return apiFetch<null>(SUBSCRIPTION_ENDPOINTS.revoke(id), { method: 'POST' });
}

/** POST /subscriptions/:id/renew */
export function renewSubscription(id: string, payload: RenewSubscriptionPayload) {
  return apiFetch<Subscription>(SUBSCRIPTION_ENDPOINTS.renew(id), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
