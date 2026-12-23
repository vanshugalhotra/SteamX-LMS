import type { StorageCleanupDto } from '../dto/admin-attention-response.dto.js';

export function toStorageCleanup(cleanup: {
  pending: number;
  oldestQueuedAt: Date | null;
}): StorageCleanupDto {
  return {
    pending: cleanup.pending,
    oldestQueuedAt: cleanup.oldestQueuedAt?.toISOString() ?? null,
  };
}
