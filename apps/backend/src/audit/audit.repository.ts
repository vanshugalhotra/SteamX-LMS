/** Stores and searches audit entries. Entries are only ever added, or deleted once expired. */
import { Injectable } from '@nestjs/common';
import { searchAny } from '../common/query/text-search.js';
import { paginatedSearch } from '../common/repositories/paginated-search.js';
import type { AuditLog, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { auditEventFilter } from './audit-events.js';
import type { AuditLogListQueryDto } from './dto/audit-log-list-query.dto.js';

@Injectable()
export class AuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.AuditLogCreateInput): Promise<void> {
    await this.prisma.auditLog.create({ data, select: { id: true } });
  }

  findMany(query: AuditLogListQueryDto): Promise<{ items: AuditLog[]; total: number }> {
    const where: Prisma.AuditLogWhereInput = {
      schoolId: query.schoolId,
      actorId: query.actorId,
      actorRole: query.actorRole,
      action: query.action,
      targetType: query.targetType,
      targetId: query.targetId,
      createdAt: {
        gte: query.from === undefined ? undefined : new Date(query.from),
        lt: query.to === undefined ? undefined : new Date(query.to),
      },
      // In AND, because the search below also uses OR.
      AND: query.event === undefined ? undefined : auditEventFilter(query.event),
      ...searchAny(['actorName', 'actorSteamxId', 'targetName'], query.q),
    };
    const orderBy = [
      { createdAt: 'desc' },
      { id: 'desc' },
    ] satisfies Prisma.AuditLogOrderByWithRelationInput[];
    return paginatedSearch({
      where,
      orderBy,
      page: query.page,
      limit: query.limit,
      findMany: (args) => this.prisma.auditLog.findMany(args),
      count: (filter) => this.prisma.auditLog.count({ where: filter }),
    });
  }

  /** The 2 years match trg_audit_logs_keep_history, which refuses to delete anything younger. */
  deleteExpired(): Promise<number> {
    return this.prisma.$executeRaw`
      DELETE FROM audit_logs WHERE created_at < now() - interval '2 years'
    `;
  }
}
