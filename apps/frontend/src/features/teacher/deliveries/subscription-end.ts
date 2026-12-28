import { daysBetween, todayInIndia } from '@/lib/india-date';
import { plural } from '@/lib/plural';

export function describeSubscriptionEnd(endsOn: string) {
  const daysLeft = daysBetween(todayInIndia(), endsOn);
  const when = daysLeft <= 0 ? 'today' : `in ${plural(daysLeft, 'day')}`;
  return `Subscription ends ${when}. Finish grading before then.`;
}
