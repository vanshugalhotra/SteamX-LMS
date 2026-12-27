import { daysBetween, todayInIndia } from '@/features/admin/subscriptions/model/dates';
import { plural } from '@/lib/plural';

export function describeSubscriptionEnd(endsOn: string) {
  const daysLeft = daysBetween(todayInIndia(), endsOn);
  const when = daysLeft <= 0 ? 'today' : `in ${plural(daysLeft, 'day')}`;
  return `Subscription ends ${when}. Finish grading before then.`;
}
