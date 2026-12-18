import { StorageCleanupDto } from '../dto/admin-attention-response.dto.js';
import { AdminSummaryResponseDto } from '../dto/admin-summary-response.dto.js';
import type { AdminSummary } from '../dashboard.types.js';

export function toAdminSummaryResponse(summary: AdminSummary): AdminSummaryResponseDto {
  return Object.assign(new AdminSummaryResponseDto(), summary);
}

export function toStorageCleanup(cleanup: {
  pending: number;
  oldestQueuedAt: Date | null;
}): StorageCleanupDto {
  return Object.assign(new StorageCleanupDto(), {
    pending: cleanup.pending,
    oldestQueuedAt: cleanup.oldestQueuedAt?.toISOString() ?? null,
  });
}
