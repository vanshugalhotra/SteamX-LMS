/** Builds the old and new values stored with an audit entry. */
import { isDeepStrictEqual } from 'node:util';
import type { Prisma } from '../generated/prisma/client.js';

type AuditValue = Prisma.InputJsonValue | null;

/** The fields worth recording, picked by hand. Never put a password or a storage key in one. */
export type AuditSnapshot = Record<string, AuditValue | Date>;
export type AuditChanges = Record<string, { old: AuditValue; new: AuditValue }>;

/** Keeps only the fields that differ. Pass null as `before` for a create, as `after` for a delete. */
export function auditChanges(
  before: AuditSnapshot | null,
  after: AuditSnapshot | null,
): AuditChanges {
  const changes: AuditChanges = {};
  for (const field of Object.keys(before ?? after ?? {})) {
    const oldValue = toAuditValue(before?.[field]);
    const newValue = toAuditValue(after?.[field]);
    if (!isDeepStrictEqual(oldValue, newValue)) {
      changes[field] = { old: oldValue, new: newValue };
    }
  }
  return changes;
}

function toAuditValue(value: AuditValue | Date | undefined): AuditValue {
  return value instanceof Date ? value.toISOString() : (value ?? null);
}
