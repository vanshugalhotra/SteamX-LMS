import type { StudentAssignmentDetail } from './model/types';

const DEFAULT_TEXT_MAX_LENGTH = 20_000;

export function textMaxLength(detail: StudentAssignmentDetail, itemId: string) {
  const item = detail.items.find((candidate) => candidate.id === itemId);
  if (
    item?.config &&
    typeof item.config === 'object' &&
    !Array.isArray(item.config) &&
    'maxLength' in item.config &&
    typeof item.config.maxLength === 'number'
  ) {
    return item.config.maxLength;
  }
  return DEFAULT_TEXT_MAX_LENGTH;
}
