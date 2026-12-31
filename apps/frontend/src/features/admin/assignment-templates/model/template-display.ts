import { plural } from '@/lib/plural';
import type { AssignmentTemplateSummary } from '@/features/assignments/model/types';

export function usedInLabel({ deliveryCount = 0 }: AssignmentTemplateSummary) {
  return deliveryCount > 0 ? `Used in ${plural(deliveryCount, 'delivery', 'deliveries')}` : null;
}
