import { apiFetch } from '@/lib/api-client';
import type { Paginated } from '@/lib/pagination';
import { buildListSearchParams } from '@/lib/search-params';
import { SCHOOL_ENDPOINTS } from './endpoints';
import type { ReportPeriod, SchoolReport } from '../model/school-report';
import type {
  CreateSchoolPayload,
  School,
  SchoolInput,
  SchoolListParams,
  SchoolPurgeResponse,
  SchoolStatus,
} from '../model/types';

const SCHOOL_PURGE_REQUEST_TIMEOUT_MS = 11 * 60_000;

/** GET /schools */
export function fetchSchools({ page, limit, q, status, sort }: SchoolListParams) {
  const search = buildListSearchParams(page, limit, {
    q,
    status: status === 'ALL' ? undefined : status,
    sort,
  });
  return apiFetch<Paginated<School>>(`${SCHOOL_ENDPOINTS.list}?${search.toString()}`);
}

/** POST /schools */
export function createSchool(payload: CreateSchoolPayload) {
  return apiFetch<School>(SCHOOL_ENDPOINTS.list, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** PATCH /schools/:id */
export function updateSchool(id: string, payload: Partial<SchoolInput>) {
  return apiFetch<School>(SCHOOL_ENDPOINTS.byId(id), {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

/** PATCH /schools/:id/status (not part of the normal update). */
export function updateSchoolStatus(id: string, status: SchoolStatus) {
  return apiFetch<School>(SCHOOL_ENDPOINTS.status(id), {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

/** DELETE /schools/:id (unused schools only) */
export function deleteSchool(id: string) {
  return apiFetch<null>(SCHOOL_ENDPOINTS.byId(id), { method: 'DELETE' });
}

/** POST /schools/:id/purge */
export function purgeSchool(id: string, confirmSchoolCode: string) {
  return apiFetch<SchoolPurgeResponse>(SCHOOL_ENDPOINTS.purge(id), {
    method: 'POST',
    body: JSON.stringify({ confirmSchoolCode }),
    signal: AbortSignal.timeout(SCHOOL_PURGE_REQUEST_TIMEOUT_MS),
    skipForbiddenHandler: true,
  });
}

/** GET /schools/:id */
export function fetchSchool(id: string, signal?: AbortSignal) {
  const path = SCHOOL_ENDPOINTS.byId(id);
  return signal ? apiFetch<School>(path, { signal }) : apiFetch<School>(path);
}

/** GET /schools/:id/report */
export function fetchSchoolReport(id: string, { from, to }: ReportPeriod) {
  const search = new URLSearchParams();
  if (from) search.set('from', from);
  if (to) search.set('to', to);
  return apiFetch<SchoolReport>(`${SCHOOL_ENDPOINTS.report(id)}?${search.toString()}`);
}
