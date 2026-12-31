/** Database rules for audit entries: never edited, and never deleted before they are 2 years old. */
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../../src/app.module.js';
import { AuditService } from '../../src/audit/audit.service.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { createTestApp } from '../support/create-test-app.js';
import { expectTriggerMessage } from '../support/setup/expect-trigger.js';

describe('audit_logs (database)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
  });

  /** Adds an entry made 2 years ago, plus or minus some days. */
  async function addEntry(daysPastTwoYears: number): Promise<string> {
    const id = randomUUID();
    await prisma.$executeRaw`
      INSERT INTO audit_logs
        (id, created_at, actor_id, actor_name, actor_steamx_id, actor_role,
         action, target_type, target_id, target_name)
      VALUES
        (${id}::uuid, now() - interval '2 years' - make_interval(days => ${daysPastTwoYears}::int),
         ${randomUUID()}::uuid, 'Admin', 'ADMIN-1', 'admin',
         'user.created', 'user', ${randomUUID()}::uuid, 'Someone')
    `;
    return id;
  }

  it('refuses to edit an entry, whatever its age', async () => {
    const id = await addEntry(1);

    await expectTriggerMessage(
      () => prisma.auditLog.update({ where: { id }, data: { actorName: 'Someone else' } }),
      'audit_logs rows cannot be updated',
    );
  });

  it('refuses to delete an entry younger than 2 years', async () => {
    const id = await addEntry(-1);

    await expectTriggerMessage(
      () => prisma.auditLog.delete({ where: { id } }),
      'audit_logs rows younger than 2 years cannot be deleted',
    );
  });

  it('cleanup deletes entries older than 2 years and keeps the rest', async () => {
    await app.get(AuditService).deleteExpired();
    const old = await addEntry(1);
    const recent = await addEntry(-1);

    await expect(app.get(AuditService).deleteExpired()).resolves.toBe(1);

    const left = await prisma.auditLog.findMany({ where: { id: { in: [old, recent] } } });
    expect(left.map((entry) => entry.id)).toEqual([recent]);
  });
});
