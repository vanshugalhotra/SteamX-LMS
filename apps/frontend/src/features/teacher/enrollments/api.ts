import { apiFetch } from '@/lib/api-client';
import type { Paginated } from '@/lib/pagination';

export interface EnrollableStudent {
  id: string;
  name: string;
  steamxId: string;
  classSection: { id: string; className: string; sectionName: string };
}

/** GET /deliveries/:id/enrollable-students (teacher-accessible; /users is admin-only). */
export function fetchEnrollableStudents(deliveryId: string, search: string) {
  const params = new URLSearchParams({ page: '1', limit: '20' });
  const text = search.trim();
  if (text) params.set('q', text.slice(0, 100));
  return apiFetch<Paginated<EnrollableStudent>>(
    `/deliveries/${deliveryId}/enrollable-students?${params.toString()}`,
  );
}
