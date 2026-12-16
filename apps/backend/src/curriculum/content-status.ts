/** Content status rules shared by courses, modules and lessons; DB triggers stay the final authority. */
import { ConflictException, NotFoundException } from '@nestjs/common';
import { ContentStatus } from '../generated/prisma/client.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { getPostgresCode, isPrismaKnownError } from '../common/errors/prisma-error.js';

const ALLOWED_TRANSITIONS: Record<ContentStatus, readonly ContentStatus[]> = {
  [ContentStatus.DRAFT]: [ContentStatus.ACTIVE, ContentStatus.ARCHIVED],
  [ContentStatus.ACTIVE]: [ContentStatus.ARCHIVED],
  [ContentStatus.ARCHIVED]: [ContentStatus.ACTIVE],
};

export function canTransitionContentStatus(current: ContentStatus, next: ContentStatus): boolean {
  return current === next || ALLOWED_TRANSITIONS[current].includes(next);
}

type StatusRecord = { status: ContentStatus };

export type ContentStatusChange<T extends StatusRecord> = {
  next: ContentStatus;
  load: () => Promise<T | null>;
  /** Compare-and-set write; returns null when the status no longer matches `current`. */
  write: (current: ContentStatus) => Promise<T | null>;
  /** Omitted for courses, which have no parent. */
  parentStatus?: (record: T) => ContentStatus;
};

/** `previous` is null when nothing was written (already at target, or a concurrent call set it). */
export type ContentStatusChangeResult<T> = { record: T; previous: ContentStatus | null };

/**
 * Applies a status change with app checks first and the DB trigger as backstop.
 * @throws NotFoundException when the record is missing.
 * @throws ConflictException INVALID_STATUS_TRANSITION or PARENT_NOT_ACTIVE.
 */
export async function changeContentStatus<T extends StatusRecord>(
  change: ContentStatusChange<T>,
): Promise<ContentStatusChangeResult<T>> {
  const { next } = change;
  const current = await change.load();
  if (!current) {
    throw new NotFoundException(API_ERROR.NOT_FOUND);
  }
  if (current.status === next) {
    return { record: current, previous: null };
  }
  if (!canTransitionContentStatus(current.status, next)) {
    throw new ConflictException(API_ERROR.INVALID_STATUS_TRANSITION);
  }
  assertParentAllows(change, current);

  let updated: T | null;
  try {
    updated = await change.write(current.status);
  } catch (error) {
    // Trigger RAISEs use integrity_constraint_violation (23000), surfaced by Prisma as P2004.
    if (
      isPrismaKnownError(error) &&
      (error.code === 'P2004' || getPostgresCode(error) === '23000')
    ) {
      throw new ConflictException(
        change.parentStatus && next === ContentStatus.ACTIVE
          ? API_ERROR.PARENT_NOT_ACTIVE
          : API_ERROR.INVALID_STATUS_TRANSITION,
      );
    }
    throw error;
  }
  if (updated) {
    return { record: updated, previous: current.status };
  }

  // Lost the compare-and-set: report what the concurrent change left behind.
  const latest = await change.load();
  if (!latest) {
    throw new NotFoundException(API_ERROR.NOT_FOUND);
  }
  if (latest.status === next) {
    return { record: latest, previous: null };
  }
  assertParentAllows(change, latest);
  throw new ConflictException(API_ERROR.INVALID_STATUS_TRANSITION);
}

function assertParentAllows<T extends StatusRecord>(
  change: ContentStatusChange<T>,
  record: T,
): void {
  if (
    change.next === ContentStatus.ACTIVE &&
    change.parentStatus &&
    change.parentStatus(record) !== ContentStatus.ACTIVE
  ) {
    throw new ConflictException(API_ERROR.PARENT_NOT_ACTIVE);
  }
}
