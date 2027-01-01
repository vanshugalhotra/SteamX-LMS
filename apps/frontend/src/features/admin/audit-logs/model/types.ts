export type AuditTargetType =
  | 'user'
  | 'school'
  | 'class_section'
  | 'subscription'
  | 'delivery'
  | 'course'
  | 'module'
  | 'lesson'
  | 'asset'
  | 'assignment_template'
  | 'assignment'
  | 'submission';

/** What happened to the record itself. */
export type AuditEvent = 'added' | 'modified' | 'deleted';

/** Who can make a recorded change. */
export type AuditActorRole = 'admin' | 'teacher';

export interface AuditLog {
  id: string;
  createdAt: string;
  /** Names are copies from the time of the change. */
  actor: { id: string; name: string; steamxId: string; role: string };
  /** For example "user.updated". */
  action: string;
  target: { type: AuditTargetType; id: string; name: string };
  schoolId: string | null;
  /** Only the fields that changed. A new record has no old values, a deleted one no new values. */
  changes: Record<string, { old: unknown; new: unknown }> | null;
  details: Record<string, unknown> | null;
  requestId: string | null;
}

export interface AuditLogListParams {
  page: number;
  limit: number;
  q: string;
  event?: AuditEvent;
  targetType?: AuditTargetType;
  schoolId?: string;
  targetId?: string;
  actorId?: string;
  actorRole?: AuditActorRole;
  /** First and last day (YYYY-MM-DD) in the admin's own time zone, both included. */
  fromDay?: string;
  toDay?: string;
}
