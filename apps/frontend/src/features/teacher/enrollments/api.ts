import { apiFetch } from '@/lib/api-client';
import type { Paginated } from '@/lib/pagination';
import { buildListSearchParams } from '@/lib/search-params';

export interface EnrollableStudent {
  id: string;
  name: string;
  steamxId: string;
  classSection: { id: string; className: string; sectionName: string };
}

/** GET /deliveries/:id/enrollable-students (teacher-accessible; /users is admin-only). */
export function fetchEnrollableStudents(deliveryId: string, search: string) {
  const params = buildListSearchParams(1, 20, { q: search.trim().slice(0, 100) });
  return apiFetch<Paginated<EnrollableStudent>>(
    `/deliveries/${deliveryId}/enrollable-students?${params.toString()}`,
  );
}
