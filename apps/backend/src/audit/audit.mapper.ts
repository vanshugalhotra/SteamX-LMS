import type { AuditLog } from '../generated/prisma/client.js';
import type { AuditLogResponseDto } from './dto/audit-log-response.dto.js';

export function toAuditLogResponse(entry: AuditLog): AuditLogResponseDto {
  return {
    id: entry.id,
    createdAt: entry.createdAt,
    actor: {
      id: entry.actorId,
      name: entry.actorName,
      steamxId: entry.actorSteamxId,
      role: entry.actorRole,
    },
    action: entry.action,
    target: { type: entry.targetType, id: entry.targetId, name: entry.targetName },
    schoolId: entry.schoolId,
    // Written only by AuditService, from typed values.
    changes: entry.changes as AuditLogResponseDto['changes'],
    details: entry.details as AuditLogResponseDto['details'],
    requestId: entry.requestId,
  };
}
