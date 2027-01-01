import { apiFetch } from '@/lib/api-client';
import type { Paginated } from '@/lib/pagination';
import { buildListSearchParams } from '@/lib/search-params';
import type { AuditLog, AuditLogListParams } from '../model/types';

/** GET /audit-logs */
export function fetchAuditLogs(params: AuditLogListParams) {
  const search = buildListSearchParams(params.page, params.limit, {
    q: params.q,
    event: params.event,
    targetType: params.targetType,
    schoolId: params.schoolId,
    targetId: params.targetId,
    actorId: params.actorId,
    actorRole: params.actorRole,
    from: params.fromDay && startOfLocalDay(params.fromDay),
    // The API excludes `to` itself, so the last day ends where the next one starts.
    to: params.toDay && startOfLocalDay(params.toDay, 1),
  });
  return apiFetch<Paginated<AuditLog>>(`/audit-logs?${search.toString()}`);
}

/** Local, because the list shows times in the admin's own time zone. */
function startOfLocalDay(day: string, addDays = 0) {
  const date = new Date(`${day}T00:00:00`);
  date.setDate(date.getDate() + addDays);
  return date.toISOString();
}
