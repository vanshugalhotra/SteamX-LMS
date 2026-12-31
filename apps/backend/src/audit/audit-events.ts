/** Sorts audit entries into records that were added, modified or deleted, for the list filter. */
import { Prisma } from '../generated/prisma/client.js';
import { AUDIT_ACTIONS } from './audit-actions.js';

export const AUDIT_EVENTS = ['added', 'modified', 'deleted'] as const;
export type AuditEvent = (typeof AUDIT_EVENTS)[number];

/** `recordEvent` in the frontend's audit-display.ts shows the same split as a badge. */
const ADDED: Prisma.AuditLogWhereInput[] = [
  { action: { in: AUDIT_ACTIONS.filter((action) => /\.(created|granted|copied)$/.test(action)) } },
  // An upload can also replace the file of an existing asset.
  {
    action: 'asset.file_uploaded',
    changes: { path: ['file', 'old'], equals: Prisma.JsonNull },
  },
];

const DELETED: Prisma.AuditLogWhereInput[] = [
  { action: { in: AUDIT_ACTIONS.filter((action) => /\.(deleted|purged)$/.test(action)) } },
  // Revoking deletes some subscriptions and only ends others earlier.
  {
    action: 'subscription.revoked',
    changes: { path: ['endDate', 'new'], equals: Prisma.JsonNull },
  },
];

export function auditEventFilter(event: AuditEvent): Prisma.AuditLogWhereInput {
  if (event === 'added') return { OR: ADDED };
  if (event === 'deleted') return { OR: DELETED };
  return { NOT: { OR: [...ADDED, ...DELETED] } };
}
